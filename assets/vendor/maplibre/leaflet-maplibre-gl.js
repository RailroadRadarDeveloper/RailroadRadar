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
			L.DomUtil.addClass(canvas, "leaflet-zoom-animated");
			if (this.options.interactive) L.DomUtil.addClass(canvas, "leaflet-interactive");
			if (this.options.className) L.DomUtil.addClass(canvas, this.options.className);
		},
		_update: function(e) {
			if (!this._map) return;
			this._offset = this._map.containerPointToLayerPoint([0, 0]);
			if (this._zooming) return;
			var container = this._container, gl = this._glMap, offset = this._map.getSize().multiplyBy(this.options.padding), topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setPosition(container, this._roundPoint(topLeft));
			this._transformGL(gl);
		},
		_transformGL: function(gl) {
			var center = this._map.getCenter();
			gl.jumpTo({
				center: [center.lng, center.lat],
				zoom: this._map.getZoom() - 1
			});
		},
		// Zooming out otherwise shrinks the last frame and the new view paints
		// its empty background (black, or the dark land color) around it. Keep
		// the last frame over the whole view until the wider map has real tiles.
		_zoomScale: function(toZoom, fromZoom) {
			if (fromZoom == null) return this._map.getZoomScale(toZoom);
			return this._map.getZoomScale(toZoom, fromZoom);
		},
		_captureHold: function() {
			if (this._held || !this._map || !this._glMap || !this._glMap._actualCanvas) return;
			var canvas = this._glMap._actualCanvas;
			var url;
			try {
				var copy = this._holdCanvas || (this._holdCanvas = document.createElement("canvas"));
				var w = Math.max(480, canvas.width >> 1), h = Math.max(1, Math.round(canvas.height * w / canvas.width));
				copy.width = w; copy.height = h;
				copy.getContext("2d").drawImage(canvas, 0, 0, w, h);
				url = copy.toDataURL("image/jpeg", 0.6);
			} catch (err) { return; }
			if (!url) return;
			var img = document.createElement("img");
			img.className = "rr-zoom-hold";
			img.alt = "";
			img.setAttribute("aria-hidden", "true");
			img.src = url;
			img.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;z-index:250;pointer-events:none;object-fit:fill;";
			this._map.getContainer().appendChild(img);
			this._held = img;
			canvas.style.visibility = "hidden";
			if (this._container) this._container.style.visibility = "hidden";
		},
		_canvasShrunk: function() {
			var canvas = this._glMap && this._glMap._actualCanvas;
			if (!canvas) return false;
			var match = /matrix\(([^,]+)/.exec(getComputedStyle(canvas).transform || "");
			return !!(match && parseFloat(match[1]) < 0.98);
		},
		_releaseHold: function() {
			if (this._canvasShrunk() && this._map && this._map._animatingZoom) {
				if (!this._releaseOnEnd) {
					this._releaseOnEnd = true;
					this._map.once("zoomend", this._releaseHold, this);
				}
				return;
			}
			this._releaseOnEnd = false;
			if (this._glMap && this._glMap._actualCanvas) this._glMap._actualCanvas.style.visibility = "";
			if (this._container) this._container.style.visibility = "";
			if (this._held && this._held.parentNode) this._held.parentNode.removeChild(this._held);
			this._held = null;
			this._wideWatch = false;
		},
		_frameHasMap: function() {
			var canvas = this._glMap && this._glMap._actualCanvas;
			if (!canvas || !canvas.width) return false;
			try {
				var probe = this._probe || (this._probe = document.createElement("canvas"));
				probe.width = 48; probe.height = 48;
				var ctx = probe.getContext("2d", { willReadFrequently: true });
				ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 48, 48);
				var data = ctx.getImageData(0, 0, 48, 48).data;
				var blank = 0, n = 0;
				for (var i = 0; i < data.length; i += 16) {
					var r = data[i], g = data[i + 1], b = data[i + 2];
					n++;
					var land = Math.abs(r - 244) < 10 && Math.abs(g - 238) < 10 && Math.abs(b - 225) < 10;
					var night = Math.abs(r - 18) < 8 && Math.abs(g - 24) < 8 && Math.abs(b - 38) < 8;
					if (land || night || (r < 8 && g < 8 && b < 8)) blank++;
				}
				return n > 0 && blank / n < 0.7;
			} catch (err) { return true; }
		},
		_watchWideFrame: function() {
			if (this._wideWatch || !this._glMap) return;
			this._wideWatch = true;
			var self = this, tries = 0;
			var check = function() {
				if (!self._held) { self._wideWatch = false; return; }
				tries++;
				if (self._frameHasMap() || tries > 24) { self._releaseHold(); return; }
				if (self._glMap) self._glMap.once("render", check);
			};
			Promise.resolve().then(function() {
				if (self._glMap) self._glMap.once("render", check);
			});
		},
		_coverZoomOut: function() {
			if (!this._glMap || !this._glMap._actualCanvas) return;
			L.DomUtil.setTransform(this._glMap._actualCanvas, null, 1);
			this._captureHold();
			if (!this._zoomOutArmed) {
				this._zoomOutArmed = true;
				this._zooming = false;
			}
			this._throttledUpdate();
			this._zooming = true;
			this._watchWideFrame();
		},
		_pinchZoom: function(e) {
			if (!this._glMap || !this._map || this._map._animatingZoom) return;
			var origin = this._pinchZoom0 != null ? this._pinchZoom0 : this._map.getZoom();
			var scale = this._zoomScale(this._map.getZoom(), origin);
			if (!(scale > 1)) { this._coverZoomOut(); return; }
			var offset = this._map.getSize().multiplyBy(this.options.padding);
			var topLeft = this._map.containerPointToLayerPoint([0, 0]).subtract(offset);
			L.DomUtil.setPosition(this._container, this._roundPoint(topLeft));
			L.DomUtil.setTransform(this._glMap._actualCanvas, null, scale);
		},
		_animateZoom: function(e) {
			var scale = this._zoomScale(e.zoom);
			if (!(scale > 1)) { this._coverZoomOut(); return; }
			var padding = this._map.getSize().multiplyBy(this.options.padding * scale);
			var viewHalf = this.getSize()._divideBy(2);
			var topLeft = this._map.project(e.center, e.zoom)._subtract(viewHalf)._add(this._map._getMapPanePos().add(padding))._round();
			var offset = this._map.project(this._map.getBounds().getNorthWest(), e.zoom)._subtract(topLeft);
			L.DomUtil.setTransform(this._glMap._actualCanvas, offset.subtract(this._offset), scale);
		},
		_zoomStart: function(e) {
			this._zooming = true;
			this._zoomSerial = (this._zoomSerial || 0) + 1;
			if (this._pinchZoom0 == null) this._pinchZoom0 = this._map.getZoom();
		},
		_zoomEnd: function() {
			if (!this._map || !this._glMap) return;
			if (this._zoomSerial != null && this._endSerial === this._zoomSerial) return;
			this._endSerial = this._zoomSerial;
			this._zooming = false;
			this._pinchZoom0 = null;
			this._zoomOutArmed = false;
			this._wideWatch = false;
			var canvas = this._glMap._actualCanvas;
			var gl = this._glMap;
			// Leave the scaled frame in place until the new view is drawn.
			// Clearing the transform first shows the empty canvas for a frame.
			var self = this;
			var finish = function() {
				if (canvas) L.DomUtil.setTransform(canvas, null, 1);
				if (!self._held || self._frameHasMap()) self._releaseHold();
			};
			gl.once('render', finish);
			setTimeout(function() { self._releaseHold(); }, 1200);
			this._update();
		},
		_transitionEnd: function(e) {
			L.Util.requestAnimFrame(function() {
				if (!this._map || !this._glMap) return;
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
