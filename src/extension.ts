import * as vscode from 'vscode';
import { NoteManager } from 'git-branch-notes';

export class BranchNotesProvider implements vscode.TreeDataProvider<BranchItem> {
  private _onDidChangeTreeData = new vscode.EventEmitter<BranchItem | undefined>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  public noteManager: NoteManager;

  constructor() {
    this.noteManager = new NoteManager();
  }

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined);
  }

  getTreeItem(element: BranchItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: BranchItem): Promise<BranchItem[]> {
    if (element) {
      return [];
    }

    try {
      const branches = await this.noteManager.getAllBranchesWithNotes();
      const branchesWithNotes = branches.filter(branch => branch.note);
      
      return branchesWithNotes.map(branch => new BranchItem(branch));
    } catch (error:any) {
      vscode.window.showErrorMessage(`Failed to get branches: ${error?.message}`);
      return [];
    }
  }
}

class BranchItem extends vscode.TreeItem {
  constructor(public branch: any) {
    super(branch.name, vscode.TreeItemCollapsibleState.None);

    this.description = branch.note || 'No note';
    this.tooltip = this.getTooltip();
    this.contextValue = branch.isRemote ? 'remoteBranch' : 'localBranch';
    
    if (branch.isCurrent) {
      this.iconPath = new vscode.ThemeIcon('star-full');
    }

    this.command = {
      command: 'gitBranchNotes.setNote',
      title: 'Set Note',
      arguments: [branch.name]
    };
  }

  private getTooltip(): string {
    return `Branch: ${this.branch.name}\nNote: ${this.branch.note || 'No note'}\nCommit: ${this.branch.commit.slice(0, 8)}`;
  }
}

export function activate(context: vscode.ExtensionContext) {
  const provider = new BranchNotesProvider();
  
  // 注册树视图
  const treeView = vscode.window.createTreeView('gitBranchNotes', {
    treeDataProvider: provider
  });

  // 注册命令
  context.subscriptions.push(
    vscode.commands.registerCommand('gitBranchNotes.showNotes', () => {
      provider.refresh();
    }),

    vscode.commands.registerCommand('gitBranchNotes.setNote', async (branchName?: string) => {
      let targetBranch = branchName;
      
      if (!targetBranch) {
        // 获取当前 Git 分支
        const gitExtension = vscode.extensions.getExtension('vscode.git')?.exports;
        const api = gitExtension?.getAPI(1);
        const repository = api?.repositories[0];
        
        if (repository) {
          targetBranch = repository.state.HEAD?.name;
        }
        
        if (!targetBranch) {
          vscode.window.showErrorMessage('No Git repository or branch found');
          return;
        }
      }

      const note = await vscode.window.showInputBox({
        prompt: `Enter note for branch ${targetBranch}`,
        placeHolder: 'Branch description...'
      });

      if (note !== undefined) {
        try {
          await provider.noteManager.setNote(targetBranch, note);
          vscode.window.showInformationMessage(`Note set for branch ${targetBranch}`);
          provider.refresh();
        } catch (error:any) {
          vscode.window.showErrorMessage(`Failed to set note: ${error?.message}`);
        }
      }
    }),

    vscode.commands.registerCommand('gitBranchNotes.syncNotes', async () => {
      try {
        await provider.noteManager.syncNotes();
        vscode.window.showInformationMessage('Branch notes synced successfully');
        provider.refresh();
      } catch (error:any) {
        vscode.window.showErrorMessage(`Failed to sync notes: ${error?.message}`);
      }
    })
  );
}

export function deactivate() {}