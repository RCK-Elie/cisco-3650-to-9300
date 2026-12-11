'use strict';

const vscode = require('vscode');
const { convertCiscoInterfaces } = require('./converter');

function getOptions() {
  const config = vscode.workspace.getConfiguration('cisco3650To9300');
  return {
    sourceLayout: config.get('sourceLayout', 'auto'),
    targetStackMember: config.get('targetStackMember', 1),
    sourcePortsPerMember: config.get('sourcePortsPerMember', 24),
    twoGigabitLastPort: config.get('twoGigabitLastPort', 36),
    targetPortCount: config.get('targetPortCount', 48)
  };
}

async function replaceRange(editor, range) {
  const source = editor.document.getText(range);
  const result = convertCiscoInterfaces(source, getOptions());

  if (result.converted === 0) {
    vscode.window.showInformationMessage('Cisco 3650 → 9300 : aucune interface compatible trouvée.');
    return;
  }

  const ok = await editor.edit(editBuilder => editBuilder.replace(range, result.output));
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
        await replaceRange(editor, fullDocument);
      }
    )
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
