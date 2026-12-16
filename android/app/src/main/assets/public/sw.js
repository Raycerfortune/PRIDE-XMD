/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-caf3a6a6'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1e471e8459328ca9567604e958b2e3ec"
  }, {
    "url": "pwa-512x512.png",
    "revision": "e7e0bf42e525dfbdd2d2fd17f8c48271"
  }, {
    "url": "pwa-192x192.png",
    "revision": "59c5798dbc970942b5ccc84045e0c6e7"
  }, {
    "url": "index.html",
    "revision": "9b02d89088e537de12a4d5fc9678c3bd"
  }, {
    "url": "icon.svg",
    "revision": "261a4307bd255ffe3968ef05fd6f13e1"
  }, {
    "url": "icon-maskable.svg",
    "revision": "40b5fa46274fdea70e72a79928352eaf"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "61a8a86e7a00f235d124d4acaf99523b"
  }, {
    "url": "assets/index-vfC5_d0q.js",
    "revision": null
  }, {
    "url": "assets/index-DnZjRXuS.css",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "61a8a86e7a00f235d124d4acaf99523b"
  }, {
    "url": "icon.svg",
    "revision": "261a4307bd255ffe3968ef05fd6f13e1"
  }, {
    "url": "pwa-192x192.png",
    "revision": "59c5798dbc970942b5ccc84045e0c6e7"
  }, {
    "url": "pwa-512x512.png",
    "revision": "e7e0bf42e525dfbdd2d2fd17f8c48271"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "1e471e8459328ca9567604e958b2e3ec"
  }, {
    "url": "manifest.webmanifest",
    "revision": "05fbe3d6b4f2f951fad99e6c3e589ea1"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/media\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    })]
  }), 'GET');
  workbox.registerRoute(/\/api\/(?:public\/site|commands|health)$/i, new workbox.NetworkFirst({
    "cacheName": "bwd-xmd-api-cache",
    "networkTimeoutSeconds": 5,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 86400
    })]
  }), 'GET');

}));
