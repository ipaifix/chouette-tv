/* Android WebView adapter. This script is only packaged in the APK. */
var ChouetteAndroid = (function () {
    'use strict';
    var databasePromise;
    var catalogStore = 'catalog';

    function source(url) {
        return '/source?url=' + encodeURIComponent(new URL(url, location.href).href);
    }

    function prepareRequest(xhr) {
        xhr.setRequestHeader('X-Chouette-Request', '1');
    }

    function hlsOptions(Library) {
        var XhrLoader = Library.DefaultConfig.loader;
        return {
            loader: class SourceLoader extends XhrLoader {
                load(context, config, callbacks) {
                    var requestedUrl = context.url;
                    super.load(Object.assign({}, context, { url: source(requestedUrl) }), config,
                        Object.assign({}, callbacks, {
                            onSuccess: function (response, stats, proxiedContext, xhr) {
                                response.url = xhr.getResponseHeader('X-Chouette-Source') || requestedUrl;
                                callbacks.onSuccess(response, stats, context, xhr);
                            }
                        }));
                }
            },
            xhrSetup: function (xhr, url) {
                xhr.open('GET', url, true);
                prepareRequest(xhr);
            }
        };
    }

    function openCatalog() {
        if (!databasePromise) {
            databasePromise = new Promise(function (resolve, reject) {
                var request = indexedDB.open(Branding.storageNamespace + '-catalog', 1);
                request.onupgradeneeded = function () { request.result.createObjectStore(catalogStore); };
                request.onsuccess = function () { resolve(request.result); };
                request.onerror = function () { reject(request.error); };
            }).catch(function (error) {
                databasePromise = null;
                throw error;
            });
        }
        return databasePromise;
    }

    function catalogOperation(mode, operation) {
        return openCatalog().then(function (database) {
            return new Promise(function (resolve, reject) {
                var transaction = database.transaction(catalogStore, mode);
                var request = operation(transaction.objectStore(catalogStore));
                transaction.oncomplete = function () { resolve(request.result); };
                transaction.onabort = function () { reject(transaction.error); };
            });
        });
    }

    var keyboardRetry;
    function showKeyboard() {
        var field = document.activeElement;
        clearTimeout(keyboardRetry);
        ChouetteNative.setKeyboardVisible(true);
        // Fire TV's WebView may still be attaching the editor after focus().
        keyboardRetry = setTimeout(function () {
            if (field && field === document.activeElement && !field.readOnly && !field.disabled) {
                ChouetteNative.setKeyboardVisible(true);
            }
        }, 200);
    }

    document.addEventListener('focusout', function (event) {
        if (event.target.matches('input, textarea')) {
            clearTimeout(keyboardRetry);
            setTimeout(function () {
                var field = document.activeElement;
                if (!field || !field.matches('input:not([readonly]), textarea:not([readonly])')) {
                    ChouetteNative.setKeyboardVisible(false);
                }
            }, 0);
        }
    });

    return {
        showKeyboard: showKeyboard,
        source: source,
        prepareRequest: prepareRequest,
        hlsOptions: hlsOptions,
        saveCatalog: function (payload) {
            return catalogOperation('readwrite', function (store) { return store.put(payload, 'current'); });
        },
        loadCatalog: function () {
            return catalogOperation('readonly', function (store) { return store.get('current'); });
        },
        clearCatalog: function () {
            return catalogOperation('readwrite', function (store) { return store.clear(); });
        },
        key: function (key, keyCode, up, repeat) {
            var event = new KeyboardEvent(up ? 'keyup' : 'keydown', { key: key, repeat: repeat, cancelable: true });
            Object.defineProperty(event, 'keyCode', { value: keyCode });
            document.dispatchEvent(event);
        },
        exit: function () { ChouetteNative.exit(); },
        keepScreenOn: function (enabled) { ChouetteNative.keepScreenOn(enabled); }
    };
})();
