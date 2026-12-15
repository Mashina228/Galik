(() => {
  'use strict';

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const bulbColors = ['#ff5964', '#ffd166', '#55d6be', '#9b8cff', '#ff9f68'];
  const garland = document.createElement('div');
  garland.className = 'new-year-garland';
  garland.setAttribute('aria-hidden', 'true');

  function makeSvgElement(name, attributes = {}) {
    const element = document.createElementNS(svgNamespace, name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    return element;
  }

  function addSide(side, height) {
    const svg = makeSvgElement('svg', {
      class: `new-year-garland__side new-year-garland__side--${side}`,
      viewBox: `0 0 48 ${height}`,
      preserveAspectRatio: 'none',
      focusable: 'false'
    });
    const direction = side === 'left' ? 1 : -1;
    const center = 24;
    const xAt = (y) => center + Math.sin((y / 104) * Math.PI * 2) * 11 * direction;
    let wirePath = `M ${xAt(0)} 0`;
    for (let y = 52; y <= height; y += 52) {
      const previousY = y - 52;
      wirePath += ` Q ${xAt(previousY + 26) + 5 * direction} ${previousY + 26} ${xAt(y)} ${y}`;
    }
    if (height % 52) {
      const lastY = Math.floor(height / 52) * 52;
      wirePath += ` Q ${xAt(lastY + (height - lastY) / 2) - 4 * direction} ${lastY + (height - lastY) / 2} ${xAt(height)} ${height}`;
    }

    svg.append(makeSvgElement('path', { class: 'new-year-garland__wire', d: wirePath }));
    for (let index = 0, y = 19; y < height - 8; index += 1, y += 42) {
      const x = xAt(y);
      const color = bulbColors[index % bulbColors.length];
      const bulb = makeSvgElement('g', {
        class: 'new-year-garland__bulb',
        style: `--bulb-color:${color};--twinkle-delay:${(index % 7) * -0.31}s`
      });
      bulb.append(makeSvgElement('rect', {
        class: 'new-year-garland__socket',
        x: x - 2.3,
        y: y - 8,
        width: 4.6,
        height: 4,
        rx: 1
      }));
      bulb.append(makeSvgElement('circle', {
        class: 'new-year-garland__light',
        cx: x,
        cy: y,
        r: 5.2,
        fill: color
      }));
      svg.append(bulb);
    }
    garland.append(svg);
  }

  function renderGarland() {
    garland.replaceChildren();
    const height = Math.max(window.innerHeight, 1);
    addSide('left', height);
    addSide('right', height);
  }

  renderGarland();
  document.body.append(garland);
  window.addEventListener('resize', renderGarland, { passive: true });
})();
