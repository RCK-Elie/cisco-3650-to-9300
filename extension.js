'use strict';

const vscode = require('vscode');
const {
  convertCiscoInterfaces,
  cleanCiscoInterfaceBlocks,
  appendRemainingPortShutdownRanges
} = require('./converter');

function getOptions() {
  const config = vscode.workspace.getConfiguration('cisco3650To9300');
  return {
    sourceLayout: config.get('sourceLayout', 'auto'),
    targetStackMember: config.get('targetStackMember', 1),
    sourcePortsPerMember: config.get('sourcePortsPerMember', 24),
    twoGigabitLastPort: config.get('twoGigabitLastPort', 36),
    targetPortCount: config.get('targetPortCount', 48),
    shutdownRemainingPorts: config.get('shutdownRemainingPorts', true)
  };
}

async function replaceRange(editor, range, completeRemainingPorts = false) {
  const source = editor.document.getText(range);
  const options = getOptions();
  const result = convertCiscoInterfaces(source, options);

  if (result.converted === 0) {
    vscode.window.showInformationMessage('Cisco 3650 → 9300 : aucune interface compatible trouvée.');
    return;
  }

  const completed = completeRemainingPorts && options.shutdownRemainingPorts
    ? appendRemainingPortShutdownRanges(result.output, options)
    : { output: result.output, addedRanges: [] };

  const ok = await editor.edit(editBuilder => editBuilder.replace(range, completed.output));
  if (!ok) {
    vscode.window.showErrorMessage('Cisco 3650 → 9300 : la modification a échoué.');
    return;
  }

  const warningText = result.warnings.length > 0
    ? ` ${result.warnings.length} référence(s) ignorée(s).`
    : '';
  vscode.window.showInformationMessage(
    `Cisco 3650 → 9300 : ${result.converted} référence(s) convertie(s).${warningText}`
  );
}

async function cleanSelectedInterfaceBlocks(editor) {
  if (editor.selection.isEmpty) {
    vscode.window.showInformationMessage('Sélectionne d’abord les blocs d’interfaces à nettoyer.');
    return;
  }

  const { start, end } = editor.selection;
  const after = editor.document.lineAt(end.line).text.slice(end.character);
  if (start.character !== 0 || (end.character !== 0 && /\S/.test(after))) {
    vscode.window.showInformationMessage('Cisco : sélectionne les blocs à partir du début de leur première ligne.');
    return;
  }

  const source = editor.document.getText(editor.selection);
  const result = cleanCiscoInterfaceBlocks(source);
  if (result.output === source) {
    vscode.window.showInformationMessage('Cisco : aucun bloc d’interface à modifier dans la sélection.');
    return;
  }

  const ok = await editor.edit(editBuilder => editBuilder.replace(editor.selection, result.output));
  if (!ok) {
    vscode.window.showErrorMessage('Cisco : le nettoyage de la sélection a échoué.');
    return;
  }

  vscode.window.showInformationMessage(
    `Cisco : ${result.replacedSeparators} séparateur(s) remplacé(s) par « exit » et mise en forme appliquée.`
  );
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerTextEditorCommand(
      'cisco3650To9300.convertSelection',
      async editor => {
        if (editor.selection.isEmpty) {
          vscode.window.showInformationMessage('Sélectionne d’abord la configuration à convertir.');
          return;
        }
        await replaceRange(editor, editor.selection);
      }
    ),
    vscode.commands.registerTextEditorCommand(
      'cisco3650To9300.convertDocument',
      async editor => {
        const lastLine = editor.document.lineAt(editor.document.lineCount - 1);
        const fullDocument = new vscode.Range(
          new vscode.Position(0, 0),
          lastLine.range.end
        );
        await replaceRange(editor, fullDocument, true);
      }
    ),
    vscode.commands.registerTextEditorCommand(
      'cisco3650To9300.cleanInterfaceBlocks',
      cleanSelectedInterfaceBlocks
    )
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
