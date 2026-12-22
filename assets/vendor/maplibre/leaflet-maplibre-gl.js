/* jshint esversion: 6, -W008, -W030, -W083 */
// Generated from src/leaflet-maplibre-gl.mjs. Run `npm run build` to update.
(function(global, factory) {
	typeof exports === "object" && typeof module !== "undefined" ? factory(exports, require("leaflet"), require("maplibre-gl")) : typeof define === "function" && define.amd ? define([
		"exports",
		"leaflet",
		"maplibre-gl"
	], factory) : (global = typeof globalThis !== "undefined" ? globalThis : global || self, factory(global.MaplibreGLLeaflet = {}, global.L, global.maplibregl));
})(this, function(exports, leaflet, maplibre_gl) {
	Object.defineProperty(exports, "__esModule", { value: true });
	//#region \0rolldown/runtime.js
	var __create = Object.create;
	var __defProp = Object.defineProperty;
	var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
	var __getOwnPropNames = Object.getOwnPropertyNames;
	var __getProtoOf = Object.getPrototypeOf;
	var __hasOwnProp = Object.prototype.hasOwnProperty;
	var __copyProps = (to, from, except, desc) => {
		if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
			key = keys[i];
			if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
				get: ((k) => from[k]).bind(null, key),
				enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
			});
		}
		return to;
	};
	var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
		value: mod,
		enumerable: true
	}) : target, mod));
	//#endregion
	leaflet = __toESM(leaflet, 1);
	maplibre_gl = __toESM(maplibre_gl, 1);
	//#region src/leaflet-maplibre-gl.mjs
	var L = leaflet.default || leaflet;
	var MaplibreGL = L.Layer.extend({
		options: {
			updateInterval: 32,
			padding: .1,
			interactive: false,
			pane: "tilePane"
		},
		initialize: function(options) {
			L.setOptions(this, options);
			this._throttledUpdate = L.Util.throttle(this._update, this.options.updateInterval, this);
		},
		onAdd: function(map) {
			if (!this._container) this._initContainer();
			var paneName = this.getPaneName();
			map.getPane(paneName).appendChild(this._container);
			this._initGL();
			this._offset = this._map.containerPointToLayerPoint([0, 0]);
			if (map.options.zoomAnimation) L.DomEvent.on(map._proxy, L.DomUtil.TRANSITION_END, this._transitionEnd, this);
		},
		onRemove: function(map) {
			if (this._map._proxy && this._map.options.zoomAnimation) L.DomEvent.off(this._map._proxy, L.DomUtil.TRANSITION_END, this._transitionEnd, this);
			var paneName = this.getPaneName();
			map.getPane(paneName).removeChild(this._container);
			this._glMap.remove();
			this._glMap = null;
		},
		getEvents: function() {
			return {
				move: this._throttledUpdate,
				zoomanim: this._animateZoom,
				zoom: this._pinchZoom,
				zoomstart: this._zoomStart,
				zoomend: this._zoomEnd,
				resize: this._resize
			};
		},
		getAttribution: function() {
			if (this.options.attributionControl) return this.options.attributionControl.customAttribution;
			var map = this._glMap;
			if (map && this.options.attributionControl !== false) {
				var style = map.getStyle();
				if (style && style.sources) return Object.keys(style.sources).map(function(sourceId) {
					var source = map.getSource(sourceId);
					return source && typeof source.attribution === "string" ? source.attribution.trim() : null;
				}).filter(Boolean).join(", ");
			}
			return "";
		},
		getMaplibreMap: function() {
			return this._glMap;
		},
		getCanvas: function() {
			return this._glMap.getCanvas();
		},
		getSize: function() {
			return this._map.getSize().multiplyBy(1 + this.options.padding * 2);
		},
		getBounds: function() {
			var halfSize = this.getSize().multiplyBy(.5);
			var center = this._map.latLngToContainerPoint(this._map.getCenter());
			return L.latLngBounds(this._map.containerPointToLatLng(center.subtract(halfSize)), this._map.containerPointToLatLng(center.add(halfSize)));
		},
		getContainer: function() {
			return this._container;
		},
		getPaneName: function() {
			return this._map.getPane(this.options.pane) ? this.options.pane : "tilePane";
		},
		_roundPoint: function(p) {
			return {
				x: Math.round(p.x),
				y: Math.round(p.y)
			};
		},
		_initContainer: function() {
			var container = this._container = L.DomUtil.create("div", "leaflet-gl-layer");
			// Same origin Leaflet uses for route lines, so a zoom scale stays pinned to the overlay.
			container.style.transformOrigin = "0 0";
			// Leaflet animates the route SVG with a 0.25 s transform transition during
			// animated zooms. Give the basemap container the same transition so it
			// follows the lines instead of jumping straight to the final scale.
			if (!document.getElementById("rr-gl-zoom-sync")) {
				var st = document.createElement("style");
				st.id = "rr-gl-zoom-sync";
				st.textContent = ".leaflet-zoom-anim .leaflet-gl-layer{transition:transform 0.25s cubic-bezier(0,0,0.25,1)}";
				document.head.appendChild(st);
			}
			this._resizeContainer();
			var offset = this._map.getSize().multiplyBy(this.options.padding);
			var topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setPosition(container, this._roundPoint(topLeft));
		},
		_resizeContainer: function() {
			var size = this.getSize();
			this._container.style.width = size.x + "px";
			this._container.style.height = size.y + "px";
		},
		_initGL: function() {
			var center = this._map.getCenter();
			var options = L.extend({}, this.options, {
				container: this._container,
				center: [center.lng, center.lat],
				zoom: this._map.getZoom() - 1,
				attributionControl: false
			});
			this._glMap = new maplibre_gl.Map(options);
			var _map = this._map;
			var _currentAttribution = this.getAttribution();
			var _getAttribution = this.getAttribution.bind(this);
			this._glMap.on("load", function() {
				if (_map && _map.attributionControl) {
					_map.attributionControl.removeAttribution(_currentAttribution);
					_map.attributionControl.addAttribution(_getAttribution());
				}
			});
			if (this._glMap.setTransformConstrain) this._glMap.setTransformConstrain(function(center, zoom) {
				return {
					center,
					zoom
				};
			});
			else {
				var transform = this._glMap.transform;
				var transformProto = Object.getPrototypeOf(transform);
				var latRangeDescriptor = Object.getOwnPropertyDescriptor(transformProto, "latRange");
				if (!latRangeDescriptor || latRangeDescriptor.set || latRangeDescriptor.writable) transform.latRange = null;
				var maxValidLatitudeDescriptor = Object.getOwnPropertyDescriptor(transformProto, "maxValidLatitude");
				if (!maxValidLatitudeDescriptor || maxValidLatitudeDescriptor.set || maxValidLatitudeDescriptor.writable) transform.maxValidLatitude = Infinity;
				if (transform._helper && transform._helper._latRange) transform._helper._latRange = [-Infinity, Infinity];
			}
			this._transformGL(this._glMap);
			if (this._glMap._canvas.canvas) this._glMap._actualCanvas = this._glMap._canvas.canvas;
			else this._glMap._actualCanvas = this._glMap._canvas;
			var canvas = this._glMap._actualCanvas;
			L.DomUtil.addClass(canvas, "leaflet-image-layer");
			// The canvas must not carry leaflet-zoom-animated. That class CSS-transitions
			// its own transform during a zoom, separately from the route overlay.
			if (this.options.interactive) L.DomUtil.addClass(canvas, "leaflet-interactive");
			if (this.options.className) L.DomUtil.addClass(canvas, this.options.className);
			this._rememberDrawn();
		},
		_update: function(e) {
			if (!this._map) return;
			this._offset = this._map.containerPointToLayerPoint([0, 0]);
			// A zoom gesture is positioning this layer with the overlay transform.
			// jumpTo here would repaint the basemap at a different origin and the
			// trains and route lines would slide across it.
			if (this._zooming || this._settleTimer || this._settling) return;
			var container = this._container, gl = this._glMap, offset = this._map.getSize().multiplyBy(this.options.padding), topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setPosition(container, this._roundPoint(topLeft));
			if (gl && gl._actualCanvas) L.DomUtil.setTransform(gl._actualCanvas, L.point(0, 0), 1);
			this._transformGL(gl);
			this._rememberDrawn();
		},
		_transformGL: function(gl) {
			if (!gl) return;
			var center = this._map.getCenter();
			gl.jumpTo({
				center: [center.lng, center.lat],
				zoom: this._map.getZoom() - 1
			});
		},
		// The view the current canvas pixels were drawn for. The zoom transform
		// scales that frame the same way Leaflet scales the route SVG.
		_rememberDrawn: function() {
			if (!this._map) return;
			var center = this._map.getCenter();
			this._drawnCenter = L.latLng(center.lat, center.lng);
			this._drawnZoom = this._map.getZoom();
		},
		// Leaflet Renderer._updateTransform, applied to this layer's container.
		// Route lines use that transform during a pinch; markers are reprojected
		// into the same layer space. Scaling the basemap from its top-left, or
		// freezing a screenshot, puts the trains and lines on a different path.
		_applyZoomTransform: function(center, zoom) {
			if (!this._map || !this._container || this._drawnZoom == null || !this._drawnCenter) return;
			var map = this._map;
			var scale = map.getZoomScale(zoom, this._drawnZoom);
			var viewHalf = map.getSize().multiplyBy(0.5 + (this.options.padding || 0));
			var drawnCenter = map.project(this._drawnCenter, zoom);
			var topLeft = viewHalf.multiplyBy(-scale).add(drawnCenter).subtract(map._getNewPixelOrigin(center, zoom));
			if (this._glMap && this._glMap._actualCanvas) L.DomUtil.setTransform(this._glMap._actualCanvas, L.point(0, 0), 1);
			L.DomUtil.setTransform(this._container, topLeft, scale);
		},
		// Keep the already-aligned frame on screen while the sharp view renders,
		// so clearing the zoom transform does not flash an empty or shifted map.
		_captureAlignedHold: function() {
			this._releaseHold();
			var canvas = this._glMap && this._glMap._actualCanvas;
			if (!canvas || !this._map || !canvas.width) return false;
			// Copy the frame with drawImage instead of encoding it with toDataURL.
			// Encoding the padded canvas synchronously froze the page for hundreds of
			// milliseconds on every zoom settle, and a trackpad pinch settles many times.
			var hold;
			try {
				hold = document.createElement("canvas");
				hold.width = canvas.width;
				hold.height = canvas.height;
				var ctx = hold.getContext("2d");
				if (!ctx) return false;
				ctx.drawImage(canvas, 0, 0);
			} catch (err) { return false; }
			var pane = this._map.getPane(this.getPaneName()) || this._map.getPane("tilePane");
			var paneRect = pane.getBoundingClientRect();
			var rect = canvas.getBoundingClientRect();
			var img = hold;
			img.className = "rr-zoom-hold";
			img.setAttribute("aria-hidden", "true");
			img.style.cssText = "position:absolute;pointer-events:none;object-fit:fill;z-index:1;";
			img.style.left = (rect.left - paneRect.left) + "px";
			img.style.top = (rect.top - paneRect.top) + "px";
			img.style.width = rect.width + "px";
			img.style.height = rect.height + "px";
			pane.appendChild(img);
			this._held = img;
			return true;
		},
		_releaseHold: function() {
			if (this._held && this._held.parentNode) this._held.parentNode.removeChild(this._held);
			this._held = null;
		},

		// Zoom-in only: drop the extra padding while zooming in (the scaled-up canvas
		// still covers the view), so the settle redraw paints far fewer pixels. The
		// full padding is restored right after the settle, before any later zoom out.
		_setPad: function(p) {
			if (!this._map || !this._container || this.options.padding === p) return;
			this.options.padding = p;
			this._resizeContainer();
			var offset = this._map.getSize().multiplyBy(p || 0);
			var topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setTransform(this._container, L.point(0, 0), 1);
			L.DomUtil.setPosition(this._container, this._roundPoint(topLeft));
			if (this._glMap) { try { this._glMap.resize(); } catch (e) {} }
		},
		_padBusy: function() {
			return !!(this._zooming || this._settling || (this._map && this._map._animatingZoom));
		},
		_cancelPadRestore: function() {
			clearTimeout(this._padRestoreTimer);
			this._padRestoreTimer = null;
		},
		_dirZoomIn: function() {
			this._cancelPadRestore();
			if (this._fullPad == null) this._fullPad = this.options.padding || 0;
			// Only record the intent here. Resizing the GL canvas now would stall the
			// next frame, delaying Leaflet's queued zoom animation start; the padding
			// is dropped at zoomstart instead, before any scaling.
			if (this._padBusy()) return;
			this._padZoomInHint = Date.now();
		},
		_dirZoomOut: function() {
			this._cancelPadRestore();
			this._padZoomInHint = false;
			// Mid-zoom: leave it; _zoomStart restores full padding before a zoom-out scales.
			if (this._padBusy()) return;
			if (this._fullPad != null && this.options.padding !== this._fullPad) this._setPad(this._fullPad);
		},
		_scheduleRestorePad: function() {
			var self = this;
			if (this._fullPad == null || this.options.padding === this._fullPad) return;
			this._cancelPadRestore();
			this._padRestoreTimer = setTimeout(function() {
				self._padRestoreTimer = null;
				if (!self._map) return;
				// Only restore while fully idle; otherwise try again later.
				if (self._padBusy()) { self._scheduleRestorePad(); return; }
				self._setPad(self._fullPad);
				self._transformGL(self._glMap);
				self._rememberDrawn();
			}, 1200);
		},
		_pinchZoom: function() {
			if (!this._glMap || !this._map || this._map._animatingZoom) return;
			this._applyZoomTransform(this._map.getCenter(), this._map.getZoom());
		},
		_animateZoom: function(e) {
			if (!e) return;
			// Programmatic zoom-out (fitBounds, flyTo) soon after a zoom-in: restore
			// full padding before this zoom's first scaling.
			if (this._fullPad != null && this.options.padding !== this._fullPad && this._drawnZoom != null && e.zoom < this._drawnZoom - 1e-6) {
				this._setPad(this._fullPad);
				this._rememberDrawn();
			}
			this._applyZoomTransform(e.center, e.zoom);
		},
		_zoomStart: function() {
			clearTimeout(this._settleTimer);
			this._settleTimer = null;
			this._zoomSerial = (this._zoomSerial || 0) + 1;
			if (this._settling) {
				this._settling = false;
				if (this._glMap && this._glMap._actualCanvas) this._glMap._actualCanvas.style.visibility = "";
				this._releaseHold();
			}
			if (this._drawnZoom == null) this._rememberDrawn();
			this._zooming = true;
			// Any new zoom cancels a pending padding restore.
			this._cancelPadRestore();
			// If the padding is reduced and this zoom was not just announced as a
			// zoom-in, put the full padding back now, before any scaling, so a
			// zoom-out (wheel, button, fitBounds, flyTo) stays covered.
			var inHint = this._padZoomInHint && Date.now() - this._padZoomInHint < 400;
			this._padZoomInHint = false;
			if (inHint && this._fullPad != null && this.options.padding !== this._zoomInPad && !(this._map._animatingZoom)) {
				this._setPad(this._zoomInPad);
				this._rememberDrawn();
			}
			if (this._fullPad != null && this.options.padding !== this._fullPad && !inHint) {
				this._setPad(this._fullPad);
				this._rememberDrawn();
			}
		},
		_zoomEnd: function() {
			if (!this._map || !this._glMap) return;
			if (this._zoomSerial != null && this._endSerial === this._zoomSerial) return;
			this._endSerial = this._zoomSerial;
			this._zooming = false;
			var self = this;
			var serial = this._zoomSerial;
			clearTimeout(this._settleTimer);
			// Batch a trackpad flurry into one redraw. The CSS transform keeps the
			// current frame glued to the overlays until then.
			// Settle now, in the same task as Leaflet's zoomend, which has already reset
			// the route SVG and markers to the new zoom. Waiting (the old 80 ms batching
			// delay) left the basemap showing the previous, still-scaled frame while the
			// lines and trains were already redrawn at the new zoom.
			self._settleZoom();
			if (self._settling && self._glMap && typeof self._glMap.redraw === "function") {
				try { self._glMap.redraw(); } catch (err) {}
			}
			self._scheduleRestorePad();
		},
		_settleZoom: function() {
			if (!this._map || !this._glMap || this._zooming || this._settling) return;
			var center = this._map.getCenter();
			var same = this._drawnCenter && this._drawnZoom != null && Math.abs(this._map.getZoom() - this._drawnZoom) < 1e-6 && Math.abs(center.lat - this._drawnCenter.lat) < 1e-8 && Math.abs(center.lng - this._drawnCenter.lng) < 1e-8;
			if (same) {
				this._rememberDrawn();
				return;
			}
			this._settling = true;
			var canvas = this._glMap._actualCanvas;
			// No snapshot hold here: _zoomEnd redraws the new view in this same task,
			// so the hold was removed before the browser ever painted it, while its
			// capture and layout reads stalled every zoom settle.
			if (canvas) canvas.style.visibility = "hidden";
			if (canvas) L.DomUtil.setTransform(canvas, L.point(0, 0), 1);
			var offset = this._map.getSize().multiplyBy(this.options.padding || 0);
			var topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setPosition(this._container, this._roundPoint(topLeft));
			var self = this;
			var done = false;
			var finish = function() {
				if (done || !self._map) return;
				done = true;
				self._settling = false;
				if (canvas) canvas.style.visibility = "";
				self._releaseHold();
				self._rememberDrawn();
			};
			this._glMap.once("render", finish);
			setTimeout(finish, 800);
			this._transformGL(this._glMap);
		},
		_transitionEnd: function(e) {
			// Remember which zoom this transition end belongs to. Its deferred
			// callback can run after the next zoom has already started (for example when
			// a padding resize delays the frame); settling then would reset the basemap
			// transform mid-animation while the route lines keep animating.
			var serial = this._zoomSerial;
			L.Util.requestAnimFrame(function() {
				if (!this._map || !this._glMap) return;
				if (serial !== this._zoomSerial || this._zooming || this._map._animatingZoom) return;
				this._resizeContainer();
				this._zoomEnd();
			}, this);
		},
		_resize: function(e) {
			this._zoomSerial = (this._zoomSerial || 0) + 1;
			this._transitionEnd(e);
		}
	});
	var maplibreGL = function(options) {
		return new MaplibreGL(options);
	};
	if (Object.isExtensible(L)) {
		L.MaplibreGL = MaplibreGL;
		L.maplibreGL = maplibreGL;
	}
	//#endregion
	exports.MaplibreGL = MaplibreGL;
	exports.default = maplibreGL;
	exports.maplibreGL = maplibreGL;
});
