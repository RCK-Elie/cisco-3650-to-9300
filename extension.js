'use strict';

const vscode = require('vscode');
const { convertCiscoInterfaces, cleanCiscoInterfaceBlocks } = require('./converter');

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

async function cleanSelectedInterfaceBlocks(editor) {
  if (editor.selection.isEmpty) {
    vscode.window.showInformationMessage('Sélectionne d’abord les blocs d’interfaces à nettoyer.');
    return;
  }

  const source = editor.document.getText(editor.selection);
  const result = cleanCiscoInterfaceBlocks(source);
  if (result.replacedSeparators === 0 && result.insertedBlankLines === 0) {
    vscode.window.showInformationMessage('Cisco : aucun séparateur « ! » à remplacer dans la sélection.');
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
        await replaceRange(editor, fullDocument);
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
