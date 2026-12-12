/* ==========================================================================
   Blumi — the numbers page
   Every figure is typed in by hand. Nothing here is fetched, measured or
   guessed in the browser. A figure with no value prints "not measured yet".
   ========================================================================== */

const NUMBERS = {
  /* Edit these by hand, once a week. Set value to null when a figure is not
     known yet. basis: "hand" = a person counted it, "none" = not measured. */
  figures: [
    { id: 'users', label: 'People with an account', value: null, unit: '', basis: 'hand' },
    { id: 'plans', label: 'Plans made', value: null, unit: '', basis: 'hand' },
    { id: 'paid', label: 'First paid member', value: null, unit: '', basis: 'hand' },
    { id: 'uptime', label: 'Uptime, last 30 days', value: null, unit: '%', basis: 'none', why: 'no uptime monitor yet' },
    { id: 'updated', label: 'Last updated', value: '11 December 2026', unit: '', basis: 'hand' }
  ]
};

const grid = document.getElementById('numbersGrid');
const basisLine = document.getElementById('numbersBasis');

const EMPTY = 'not measured yet';

function format(value, unit) {
  if (value == null || value === '') return EMPTY;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const number = new Intl.NumberFormat('en-GB').format(value);
    return unit ? `${number}${unit}` : number;
  }
  return String(value);
}

function joinList(items) {
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function renderFigure(figure) {
  const item = document.createElement('li');
  item.className = 'numbers-figure';

  const empty = figure.value == null || figure.value === '';
  const value = document.createElement('span');
  value.className = empty ? 'numbers-value is-empty' : 'numbers-value';
  value.textContent = format(figure.value, figure.unit);

  const label = document.createElement('span');
  label.className = 'numbers-label';
  label.textContent = figure.label;

  const basis = document.createElement('span');
  basis.className = 'numbers-basis-tag' + (figure.basis === 'none' ? ' is-none' : '');
  basis.textContent = figure.basis === 'none' ? 'not measured' : 'counted by hand';

  item.append(value, label, basis);
  return item;
}

function renderBasis(figures) {
  const byHand = figures.filter((figure) => figure.basis === 'hand').map((figure) => figure.label);
  const notMeasured = figures
    .filter((figure) => figure.basis !== 'hand')
    .map((figure) => (figure.why ? `${figure.label} (${figure.why})` : figure.label));

  const parts = [];
  if (byHand.length) parts.push(`Measured by hand: ${joinList(byHand)}.`);
  if (notMeasured.length) parts.push(`Not measured at all: ${joinList(notMeasured)}.`);

  basisLine.textContent = parts.join(' ');
}

function render() {
  if (!grid) return;

  const figures = Array.isArray(NUMBERS.figures) ? NUMBERS.figures : [];
  grid.replaceChildren(...figures.map(renderFigure));
  if (basisLine) renderBasis(figures);
}

render();
