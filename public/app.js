// Everything in a handover is untrusted text, so it only enters the page through textContent.
(() => {
  const $ = (selector) => document.querySelector(selector);
  const main = $('main');
  const statusLine = $('#status');
  const errorBox = $('#error');
  const result = $('#result');
  const morning = $('#morning');
  const json = $('#json');

  const STATE = {
    new_tonight: 'New tonight', still_open: 'Still open', newly_resolved: 'Resolved tonight', resolved_earlier: 'Resolved earlier',
  };
  const WAIT_LIMIT_MS = 120_000;
  let latestRequest = 0;

  const el = (tag, options = {}, ...children) => {
    const node = document.createElement(tag);
    if (options.className) node.className = options.className;
    if (options.text !== undefined) node.textContent = options.text;
    node.append(...children);
    return node;
  };

  const useOwnData = () => $('input[value="own"]').checked;
  const showDataField = () => { $('#own-data').hidden = !useOwnData(); };

  // The service sends one text. Splitting it here lets room and action stand out without showing them twice.
  const splitText = ({ text, action }) => {
    const at = action ? text.indexOf(action) : -1;
    if (at >= 0) return { heading: text.slice(0, at + action.length).replace(/\.$/, ''), fact: text.slice(at + action.length).trim() };
    const colon = text.indexOf(': ');
    return colon > 0 ? { heading: text.slice(0, colon), fact: text.slice(colon + 2) } : { heading: '', fact: text };
  };

  const showSources = (item, sources) => {
    const details = el('details', {}, el('summary', { text: item.flags.length > 0 ? 'Notes and original text' : 'Original text' }));
    if (item.flags.length > 0) details.append(el('ul', { className: 'notes' }, ...item.flags.map((text) => el('li', { text }))));
    for (const id of item.refs) {
      const quote = el('blockquote', { text: sources[id] ? sources[id].text : 'This source is missing.' });
      quote.dir = 'auto';
      details.append(el('div', { className: 'source' }, el('p', { text: `Original text · ${id}` }), quote));
    }
    return details;
  };

  const showItem = (item, sources) => {
    const { heading, fact } = splitText(item);
    const node = el('li', { className: 'item' });
    if (heading) node.append(el('h4', { text: heading }));
    if (fact) node.append(' ', el('p', { className: 'fact', text: fact }));
    node.append(showSources(item, sources));
    return node;
  };

  // The state is a heading for its group, so that it is not repeated on every item.
  const showByState = (items, sources) => Object.keys(STATE).flatMap((state) => {
    const group = items.filter((item) => item.state === state);
    return group.length === 0 ? [] : [el('h3', { text: STATE[state] }), el('ul', {}, ...group.map((item) => showItem(item, sources)))];
  });

  const formatMorning = (date) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date}T00:00:00Z`)).replace(',', '');

  const showHandover = (handover) => {
    const { items, sources, warnings } = handover;
    const title = el('h2', { text: `Handover for ${formatMorning(handover.morningDate)}` });
    title.tabIndex = -1;
    result.append(title);
    if (warnings.length > 0) {
      result.append(el('div', { className: 'warnings' }, el('strong', { text: 'Check the data' }), el('ul', {}, ...warnings.map((text) => el('li', { text })))));
    }
    if (items.length === 0) {
      result.append(el('p', { text: 'No items. This does not mean that the night was quiet: check that the data is complete.' }));
    } else {
      const of = (priority) => items.filter((item) => item.priority === priority);
      const [act, pending, fyi] = [of('act'), of('pending'), of('fyi')];
      const none = (text) => el('p', { text });
      // An earlier shift asked for these, so the manager may still chase them. The items stay in their own group.
      const resolved = items.filter((item) => item.state === 'newly_resolved').map((item) => splitText(item).heading);
      if (resolved.length > 0) result.append(el('p', { className: 'resolved', text: `Resolved tonight: ${resolved.join('; ')}` }));
      result.append(el('section', { className: 'act' }, el('h2', { text: `Act now (${act.length})` }),
        ...(act.length > 0 ? showByState(act, sources) : [none('No item is marked for action.')])));
      result.append(el('section', { className: 'compact' }, el('h2', { text: `Pending (${pending.length})` }),
        ...(pending.length > 0 ? showByState(pending, sources) : [none('No item is pending.')])));
      if (fyi.length > 0) {
        result.append(el('details', { className: 'fyi compact' },
          el('summary', {}, el('h2', { text: `For your information (${fyi.length})` })), ...showByState(fyi, sources)));
      }
    }
    title.focus();
    // On a phone the form would otherwise fill half of the screen.
    title.scrollIntoView?.({ block: 'start' });
  };

  const RETRY = {
    // The button says the rest.
    now: '',
    later: 'Trying now does not help yet. Wait a while first.',
    no: 'Retrying does not help until the problem is fixed.',
  };

  const showError = ({ message, retry, fields = [], requestId }, seconds) => {
    const wait = retry === 'later' && seconds ? `Trying now does not help yet. Wait about ${seconds} seconds first.` : RETRY[retry];
    errorBox.append(el('strong', { text: 'No handover' }), el('p', { text: message }));
    if (fields.length > 0) errorBox.append(el('ul', { className: 'notes' }, ...fields.map(({ field, problem }) => el('li', { text: `${field} ${problem}` }))));
    if (wait) errorBox.append(el('p', { text: wait }));
    if (requestId) errorBox.append(el('p', { className: 'id', text: `Request ID: ${requestId}` }));
    if (retry !== 'no') {
      const button = el('button', { text: 'Try again' });
      button.type = 'button';
      button.addEventListener('click', load);
      errorBox.append(button);
    }
  };

  const problem = (message, retry) => ({ failure: { message, retry } });

  const readOwnData = () => {
    try {
      const data = JSON.parse(json.value);
      const isObject = data !== null && typeof data === 'object' && !Array.isArray(data);
      return { data: isObject && morning.value ? { ...data, morningDate: morning.value } : data };
    } catch {
      return problem('The pasted text is not valid JSON.', 'no');
    }
  };

  const readSample = async (signal) => {
    const [feed, log] = await Promise.all(['sample/events.json', 'sample/night-logs.md'].map((url) => fetch(url, { signal })));
    if (!feed.ok || !log.ok) return problem('The sample data could not be loaded.', 'now');
    const { hotel, events } = await feed.json();
    return { data: { hotel, events, proseText: await log.text(), morningDate: morning.value } };
  };

  const request = async (signal) => {
    try {
      const input = useOwnData() ? readOwnData() : await readSample(signal);
      if (input.failure) return input;
      const response = await fetch('handover', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input.data), signal,
      });
      const body = await response.json().catch(() => null);
      if (response.ok && body && Array.isArray(body.items)) return { handover: body };
      if (body && body.error) return { failure: body.error, seconds: Number(response.headers.get('Retry-After')) || 0 };
      return problem('The service sent no usable answer. It may still be starting.', 'now');
    } catch {
      return problem('The service did not answer. Check the connection.', 'now');
    }
  };

  async function load() {
    const id = latestRequest += 1;
    // Cleared first, so that an old handover is never read as the answer to a new request.
    result.replaceChildren();
    errorBox.replaceChildren();
    main.setAttribute('aria-busy', 'true');
    statusLine.hidden = false;
    statusLine.textContent = 'Reading the night’s entries… The first request can take a little longer while the service starts.';
    const outcome = await request(AbortSignal.timeout(WAIT_LIMIT_MS));
    if (id !== latestRequest) return;
    statusLine.textContent = '';
    statusLine.hidden = true;
    if (outcome.handover) showHandover(outcome.handover);
    else showError(outcome.failure, outcome.seconds);
    main.setAttribute('aria-busy', 'false');
  }

  $('form').addEventListener('submit', (event) => { event.preventDefault(); load(); });
  for (const choice of document.querySelectorAll('input[name="data"]')) choice.addEventListener('change', showDataField);
  json.addEventListener('input', () => {
    try {
      const date = JSON.parse(json.value).morningDate;
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) morning.value = date;
    } catch { /* Still being typed. */ }
  });
  // A browser can restore the choice after a reload.
  showDataField();
})();
