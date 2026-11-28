// *****************************************************************************
// Copyright (C) 2018 TypeFox and others.
//
// This program and the accompanying materials are made available under the
// terms of the Eclipse Public License v. 2.0 which is available at
// http://www.eclipse.org/legal/epl-2.0.
//
// This Source Code may also be made available under the following Secondary
// Licenses when the conditions for such availability set forth in the Eclipse
// Public License v. 2.0 are satisfied: GNU General Public License, version 2
// with the GNU Classpath Exception which is available at
// https://www.gnu.org/software/classpath/license.html.
//
// SPDX-License-Identifier: EPL-2.0 OR GPL-2.0-only WITH Classpath-exception-2.0
// *****************************************************************************
import { __decorate } from "tslib";
import { inject, injectable, named, postConstruct } from '@theia/core/shared/inversify';
import URI from '@theia/core/lib/common/uri';
import { ResourceProvider, ReferenceCollection, ContributionProvider, OS, Emitter } from '@theia/core';
import { EditorPreferences } from '@theia/editor/lib/common/editor-preferences';
import { MonacoEditorModel } from './monaco-editor-model.js';
import { MonacoToProtocolConverter } from './monaco-to-protocol-converter.js';
import { ProtocolToMonacoConverter } from './protocol-to-monaco-converter.js';
import { ILogger } from '@theia/core/lib/common/logger';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { StandaloneServices } from '@theia/monaco-editor-core/esm/vs/editor/standalone/browser/standaloneServices.js';
import { ITextResourcePropertiesService } from '@theia/monaco-editor-core/esm/vs/editor/common/services/textResourceConfiguration.js';
export const MonacoEditorModelFactory = Symbol('MonacoEditorModelFactory');
export const MonacoEditorModelFilter = Symbol('MonacoEditorModelFilter');
let MonacoTextModelService = class MonacoTextModelService {
    constructor() {
        this._models = new ReferenceCollection(uri => this.loadModel(new URI(uri)));
        this._visibleModels = new Set();
        this.onDidCreateEmitter = new Emitter();
        this.modelOptions = {
            'editor.tabSize': 'tabSize',
            'editor.insertSpaces': 'insertSpaces',
            'editor.indentSize': 'indentSize'
        };
    }
    init() {
        const resourcePropertiesService = StandaloneServices.get(ITextResourcePropertiesService);
        if (resourcePropertiesService) {
            resourcePropertiesService.getEOL = () => {
                const eol = this.editorPreferences['files.eol'];
                if (eol && eol !== 'auto') {
                    return eol;
                }
                return OS.backend.EOL;
            };
        }
        this._models.onDidCreate(model => {
            const filters = this.filters.getContributions();
            if (filters.some(filter => filter.filter(model))) {
                return;
            }
            this._visibleModels.add(model);
            const dispose = model.onWillDispose(() => {
                this._visibleModels.delete(model);
                dispose.dispose();
            });
            this.onDidCreateEmitter.fire(model);
        });
    }
    canvasReservations = new Map();
    canvasReserveModels(uris) {
        const keys = [...new Set(uris)];
        const predecessors = keys.map(key => this.canvasReservations.get(key)).filter(Boolean);
        let resolve;
        const gate = new Promise(done => { resolve = done; });
        for (const key of keys) this.canvasReservations.set(key, gate);
        let released = false;
        return { ready: async () => { await Promise.all(predecessors); await this.canvasWaitForModels(keys); }, release: () => {
            if (released) return; released = true;
            for (const key of keys) if (this.canvasReservations.get(key) === gate) this.canvasReservations.delete(key);
            resolve();
        } };
    }
    async canvasWaitForModels(uris) {
        const collection = this._models;
        while (uris.some(uri => collection.pendingValues.has(JSON.stringify(uri)))) {
            await Promise.allSettled(uris.map(uri => collection.pendingValues.get(JSON.stringify(uri))).filter(Boolean));
        }
    }
    canvasAdoptPrepared(uri, model, notify) {
        const collection = this._models;
        const key = JSON.stringify(uri);
        if (collection.pendingValues.has(key) || collection._values.has(key) || collection.references.has(key)) throw new Error('Cannot adopt over an existing/pending source model');
        collection._keys.set(key, uri); collection._values.set(key, model);
        const reference = collection.doAcquire(key, model);
        this._visibleModels.add(model);
        const remove = model.onWillDispose(() => { this._visibleModels.delete(model); remove.dispose(); });
        notify(() => { if (!model.isDisposed()) this.onDidCreateEmitter.fire(model); });
        return reference;
    }
    get models() {
        return Array.from(this._visibleModels);
    }
    get(uri) {
        return this._models.get(uri);
    }
    get onDidCreate() {
        return this.onDidCreateEmitter.event;
    }
    createModelReference(raw) {
        const reserved = this.canvasReservations.get(raw.toString());
        if (reserved) return reserved.then(() => this.createModelReference(raw));
        return this._models.acquire(raw.toString());
    }
    async loadModel(uri) {
        await this.editorPreferences.ready;
        const resource = await this.resourceProvider(uri);
        const model = await (await this.createModel(resource)).load();
        return model;
    }
    createModel(resource) {
        const factory = this.factories.getContributions().find(({ scheme }) => resource.uri.scheme === scheme);
        return factory ? factory.createModel(resource) : new MonacoEditorModel(resource, this.m2p, this.p2m, this.logger, this.editorPreferences);
    }
    toModelOption(editorPreference) {
        switch (editorPreference) {
            case 'editor.tabSize': return 'tabSize';
            case 'editor.indentSize': return 'indentSize';
            case 'editor.insertSpaces': return 'insertSpaces';
            case 'editor.bracketPairColorization.enabled':
            case 'editor.bracketPairColorization.independentColorPoolPerBracketType':
                return 'bracketColorizationOptions';
            case 'editor.trimAutoWhitespace': return 'trimAutoWhitespace';
        }
        return undefined;
    }
    registerTextModelContentProvider(scheme, provider) {
        return {
            dispose() {
                // no-op
            }
        };
    }
    canHandleResource(resource) {
        return this.fileService.canHandleResource(URI.fromComponents(resource));
    }
};
__decorate([
    inject(ResourceProvider)
], MonacoTextModelService.prototype, "resourceProvider", void 0);
__decorate([
    inject(EditorPreferences)
], MonacoTextModelService.prototype, "editorPreferences", void 0);
__decorate([
    inject(MonacoToProtocolConverter)
], MonacoTextModelService.prototype, "m2p", void 0);
__decorate([
    inject(ProtocolToMonacoConverter)
], MonacoTextModelService.prototype, "p2m", void 0);
__decorate([
    inject(ContributionProvider),
    named(MonacoEditorModelFactory)
], MonacoTextModelService.prototype, "factories", void 0);
__decorate([
    inject(ContributionProvider),
    named(MonacoEditorModelFilter)
], MonacoTextModelService.prototype, "filters", void 0);
__decorate([
    inject(ILogger),
    named('monaco:MonacoTextModelService')
], MonacoTextModelService.prototype, "logger", void 0);
__decorate([
    inject(FileService)
], MonacoTextModelService.prototype, "fileService", void 0);
__decorate([
    postConstruct()
], MonacoTextModelService.prototype, "init", null);
MonacoTextModelService = __decorate([
    injectable()
], MonacoTextModelService);
export { MonacoTextModelService };
//# sourceMappingURL=monaco-text-model-service.js.map