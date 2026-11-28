class CodeActionItem {
    constructor(action, provider, highlightRange) {
        this.action = action;
        this.provider = provider;
        this.highlightRange = highlightRange;
    }
    async resolve(token) {
        if (this.provider?.resolveCodeAction && !this.action.edit) {
            const sourceGuard = this.canvasSourceEditGuard;
            if (sourceGuard && token.isCancellationRequested) return this;
            const sourceCapture = sourceGuard ? await sourceGuard.beginResolve() : undefined;
            if (sourceGuard && token.isCancellationRequested) return this;
            let action;
            try {
                action = await this.provider.resolveCodeAction(sourceGuard ? sourceGuard.originalAction : this.action, token);
            }
            catch (err) {
                onUnexpectedExternalError(err);
            }
            if (action) {
                this.action.edit = sourceGuard ? sourceGuard.resolved(sourceCapture, action.edit) : action.edit;
            }
        }
        return this;
    }
}
