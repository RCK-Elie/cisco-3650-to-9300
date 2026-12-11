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
 * Nettoie une sélection de blocs d'interfaces Cisco :
 * - remplace uniquement les lignes contenant « ! » par « exit » ;
 * - ajoute exactement une ligne vide avant l'interface suivante.
 */
function cleanCiscoInterfaceBlocks(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const hadFinalEol = text.endsWith('\n');
  const lines = text.split(/\r?\n/);
  const outputLines = [];
  let replacedSeparators = 0;
  let insertedBlankLines = 0;

  for (const sourceLine of lines) {
    let line = sourceLine;
    const separator = line.match(/^(\s*)!\s*$/);
    if (separator) {
      line = `${separator[1]}exit`;
      replacedSeparators += 1;
    }

    if (/^\s*interface\b/i.test(line)) {
      let previousNonBlank = outputLines.length - 1;
      while (previousNonBlank >= 0 && /^\s*$/.test(outputLines[previousNonBlank])) {
        previousNonBlank -= 1;
      }

      if (previousNonBlank >= 0 && /^\s*exit\s*$/i.test(outputLines[previousNonBlank])) {
        const existingBlankCount = outputLines.length - previousNonBlank - 1;
        outputLines.splice(previousNonBlank + 1);
        outputLines.push('');
        if (existingBlankCount === 0) {
          insertedBlankLines += 1;
        }
      }
    }

    outputLines.push(line);
  }

  let output = outputLines.join(eol);
  if (!hadFinalEol && output.endsWith(eol)) {
    output = output.slice(0, -eol.length);
  }

  return { output, replacedSeparators, insertedBlankLines };
}

module.exports = { convertCiscoInterfaces, cleanCiscoInterfaceBlocks };
