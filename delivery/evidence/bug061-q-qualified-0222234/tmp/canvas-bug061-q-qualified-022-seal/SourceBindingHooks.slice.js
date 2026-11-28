      beginWorkspaceEdit: () => session.bulkAdapter.providerEdits.begin(this),
      guardWorkspaceEdit: (capture, result) => session.bulkAdapter.providerEdits.wrapWorkspaceEdit(capture, result),
      guardCodeAction: (item, capture) => session.bulkAdapter.providerEdits.bindCodeAction(item, capture),