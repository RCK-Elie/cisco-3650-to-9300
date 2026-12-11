'use strict';

/**
 * Convertit les références GigabitEthernet d'un stack 3650 vers un 9300.
 * Membre source 1 : ports 1..N -> ports 1..N
 * Membre source 2 : ports 1..N -> ports N+1..2N
 */
function convertCiscoInterfaces(text, options = {}) {
  const sourcePortsPerMember = options.sourcePortsPerMember ?? 24;
  const requestedLayout = options.sourceLayout ?? 'auto';
  const targetStackMember = options.targetStackMember ?? 1;
  const twoGigabitLastPort = options.twoGigabitLastPort ?? 36;
  const targetPortCount = options.targetPortCount ?? 48;

  let converted = 0;
  const warnings = [];

  const hasSecondMember = /\b(?:GigabitEthernet|Gi)2\s*\/\s*0\s*\/\s*\d+/i.test(text);
  const sourceLayout = requestedLayout === 'auto'
    ? (hasSecondMember ? 'stack-2x24' : 'single-48')
    : requestedLayout;

  // Long et court : GigabitEthernet1/0/1, Gi1/0/1, avec sous-interface éventuelle.
  const interfacePattern = /\b(?:GigabitEthernet|Gi)(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)(\.\d+)?\b/gi;

  const output = text.replace(interfacePattern, (original, memberRaw, slotRaw, portRaw, subInterface = '') => {
    const sourceMember = Number(memberRaw);
    const slot = Number(slotRaw);
    const sourcePort = Number(portRaw);

    // On ne touche qu'aux ports cuivre, slot 0, correspondant au mode choisi.
    const validMember = sourceLayout === 'stack-2x24'
      ? sourceMember >= 1 && sourceMember <= 2
      : sourceMember === 1;
    if (slot !== 0 || !validMember) {
      return original;
    }

    const maxSourcePort = sourceLayout === 'stack-2x24'
      ? sourcePortsPerMember
      : targetPortCount;
    if (sourcePort < 1 || sourcePort > maxSourcePort) {
      warnings.push(`${original} ignorée : port hors plage 1-${maxSourcePort}`);
      return original;
    }

    const targetPort = sourceLayout === 'stack-2x24'
      ? ((sourceMember - 1) * sourcePortsPerMember) + sourcePort
      : sourcePort;
    if (targetPort > targetPortCount) {
      warnings.push(`${original} ignorée : le port cible ${targetPort} dépasse ${targetPortCount}`);
      return original;
    }

    const targetType = targetPort <= twoGigabitLastPort
      ? 'TwoGigabitEthernet'
      : 'TenGigabitEthernet';

    converted += 1;
    return `${targetType}${targetStackMember}/0/${targetPort}${subInterface}`;
  });

  return { output, converted, warnings: [...new Set(warnings)], sourceLayout };
}

/**
 * Nettoie les blocs d'interfaces IOS sélectionnés, sans toucher aux séparateurs globaux ou imbriqués.
 */
function cleanCiscoInterfaceBlocks(text) {
  // Garder les fins de ligne originales, y compris si la sélection mélange LF et CRLF.
  const parts = text.split(/(\r?\n)/);
  const output = [];
  let inInterface = false;
  let closedInterface = false;
  let lastNonBlank = -1;
  let replacedSeparators = 0;
  let insertedBlankLines = 0;

  for (let i = 0; i < parts.length; i += 2) {
    let line = parts[i];
    const eol = parts[i + 1] ?? '';
    if (/^interface[ \t]+\S/i.test(line)) {
      if (closedInterface) {
        const blankCount = output.length - lastNonBlank - 1;
        const previousEol = output[lastNonBlank].eol;
        output.splice(lastNonBlank + 1, blankCount, { line: '', eol: previousEol });
        if (blankCount === 0) insertedBlankLines += 1;
      }
      inInterface = true;
      closedInterface = false;
    } else if (/^![ \t]*$/.test(line)) {
      if (inInterface) {
        line = 'exit';
        replacedSeparators += 1;
        inInterface = false;
        closedInterface = true;
      }
    } else if (/^exit[ \t]*$/i.test(line) && inInterface) {
      inInterface = false;
      closedInterface = true;
    } else if (/^\S/.test(line) || (!inInterface && /\S/.test(line))) {
      // Une autre section IOS met fin à la portée du bloc d'interface.
      inInterface = false;
      closedInterface = false;
    }
    if (/\S/.test(line)) lastNonBlank = output.length;
    output.push({ line, eol });
  }

  return { output: output.map(({ line, eol }) => line + eol).join(''), replacedSeparators, insertedBlankLines };
}

/**
 * Sur une conversion complète vers un modèle 48 ports, ajoute des ranges en
 * shutdown pour les ports physiques situés après le dernier port configuré.
 */
function appendRemainingPortShutdownRanges(text, options = {}) {
  const targetStackMember = options.targetStackMember ?? 1;
  const twoGigabitLastPort = options.twoGigabitLastPort ?? 36;
  const targetPortCount = options.targetPortCount ?? 48;

  // Cette fonction est volontairement limitée au profil 48 ports demandé.
  if (targetPortCount !== 48) {
    return { output: text, addedRanges: [] };
  }

  let highestPort = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!/^\s*interface(?:\s+range)?\s+/i.test(line)) continue;

    const fullReferences = line.matchAll(
      /(?:TwoGigabitEthernet|TenGigabitEthernet)(\d+)\s*\/\s*0\s*\/\s*(\d+)\b/gi
    );
    for (const match of fullReferences) {
      if (Number(match[1]) === targetStackMember) {
        highestPort = Math.max(highestPort, Number(match[2]));
      }
    }

    // Prend aussi en compte la forme abrégée d'un range : « 1/0/25 - 36 ».
    const shortRangeEnd = line.match(/-\s*(\d+)\s*$/);
    if (shortRangeEnd && highestPort > 0) {
      highestPort = Math.max(highestPort, Number(shortRangeEnd[1]));
    }
  }

  if (highestPort < 1 || highestPort >= targetPortCount) {
    return { output: text, addedRanges: [] };
  }

  const addedRanges = [];
  const firstRemainingPort = highestPort + 1;
  if (firstRemainingPort <= twoGigabitLastPort) {
    addedRanges.push({
      type: 'TwoGigabitEthernet',
      start: firstRemainingPort,
      end: twoGigabitLastPort
    });
  }

  const firstTenGigabitPort = Math.max(firstRemainingPort, twoGigabitLastPort + 1);
  if (firstTenGigabitPort <= targetPortCount) {
    addedRanges.push({
      type: 'TenGigabitEthernet',
      start: firstTenGigabitPort,
      end: targetPortCount
    });
  }

  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const blocks = addedRanges.map(range => [
    `interface range ${range.type}${targetStackMember}/0/${range.start} - ${range.end}`,
    ' shutdown',
    'exit'
  ].join(eol)).join(eol + eol);

  const separator = text.length === 0
    ? ''
    : (text.endsWith(eol + eol) ? '' : (text.endsWith(eol) ? eol : eol + eol));

  return { output: text + separator + blocks, addedRanges };
}

module.exports = {
  convertCiscoInterfaces,
  cleanCiscoInterfaceBlocks,
  appendRemainingPortShutdownRanges
};
