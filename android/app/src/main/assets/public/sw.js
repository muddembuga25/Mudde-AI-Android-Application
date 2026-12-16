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
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "adc7fd6885b44efe2bfff806d2f5e2f0"
  }, {
    "url": "pwa-512x512.png",
    "revision": "d8248b519db31368ed3bbd4802ebfc31"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8d5ad8f6c2029612b5151af2580f7ad3"
  }, {
    "url": "index.html",
    "revision": "010cd85e52f154f4201d0d8dd6f4c978"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "88eedfb5bbe578e91698df6a6a27c020"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-CE5dLl_q.js",
    "revision": null
  }, {
    "url": "assets/web-CDTb9BzY.js",
    "revision": null
  }, {
    "url": "assets/web-BchIK75F.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Dzkdzyfv.js",
    "revision": null
  }, {
    "url": "assets/index.es-CnDe2Owb.js",
    "revision": null
  }, {
    "url": "assets/index-f8kxHu4B.js",
    "revision": null
  }, {
    "url": "assets/index-Br0xZk3d.css",
    "revision": null
  }, {
    "url": "assets/html2canvas-BxwnPMSM.js",
    "revision": null
  }, {
    "url": "assets/aistudio/1_cb1565a4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/1_693d5b4a.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "88eedfb5bbe578e91698df6a6a27c020"
  }, {
    "url": "pwa-192x192.png",
    "revision": "8d5ad8f6c2029612b5151af2580f7ad3"
  }, {
    "url": "pwa-512x512.png",
    "revision": "d8248b519db31368ed3bbd4802ebfc31"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "adc7fd6885b44efe2bfff806d2f5e2f0"
  }, {
    "url": "assets/aistudio/1_693d5b4a.png",
    "revision": "51dfcdc07716889bb8f9e9a8c85feef0"
  }, {
    "url": "assets/aistudio/1_cb1565a4.png",
    "revision": "1fa5ee808f6158ff0bb60ed53d95b501"
  }, {
    "url": "manifest.webmanifest",
    "revision": "42ac030d20f376d389ad664036396723"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
