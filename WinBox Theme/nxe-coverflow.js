import * as THREE from 'three';

class NxeCoverflowEngine {
    constructor() {
        this.currentStyle = 'NXE (Default)';
        this.visibleRange = 25; 
        
        this.gameData = []; 
        this.activeMeshes = new Map(); 
        this.currentIndex = 0;
        
        this.cameraBaseY = 0.5; 
        this.meshBaseY = -0.5;
        this.globalScale = 2.5;

        this.enableRounding = true;
        this.coverRadius = 0.15;
        this.enableReflections = true;
        
        this.currentSpacing = 5.5; 

        this.geometryCache = new Map();

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        
        this.textureLoader = new THREE.TextureLoader();
        
        const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
        this.scene.add(ambientLight);
        
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.5);
        dirLight.position.set(5, 10, 7.5);
        this.scene.add(dirLight);

        this.targetCameraX = 0;
        this.targetCameraY = this.cameraBaseY;
        this.targetCameraZ = 14;

        this.init();
    }

    init() {
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.renderer.setClearColor(0x000000, 0); 
        
        document.body.style.margin = "0";
        document.body.style.overflow = "hidden";
        document.body.appendChild(this.renderer.domElement);

        this.camera.position.set(0, this.cameraBaseY, 14);

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        this.animate();
    }

    loadGames(jsonPayload, style = 'NXE (Default)') {
        try {
            this.gameData = JSON.parse(jsonPayload);
        } catch (e) {
            this.gameData = [];
        }
        
        this.currentStyle = style;

        if (this.gameData.length > 0) {
            const config = this.getSystemConfig(this.gameData[0].system, this.gameData[0].name);
            this.currentSpacing = config.spacing;
        } else {
            this.currentSpacing = 5.8;
        }
        
        for (const [index, mesh] of this.activeMeshes.entries()) {
            this.destroyMesh(index);
        }
        this.activeMeshes.clear();
        
        this.updateVirtualization();
    }

    setSelectedIndex(index) {
        if (index < 0) index = 0;
        if (index >= this.gameData.length) index = this.gameData.length - 1;
        
        this.currentIndex = index;
        this.updateVirtualization();
    }

    updateVirtualization() {
        if (this.gameData.length === 0) return;

        const startIdx = Math.max(0, this.currentIndex - this.visibleRange);
        const endIdx = Math.min(this.gameData.length - 1, this.currentIndex + this.visibleRange);

        for (const [index, mesh] of this.activeMeshes.entries()) {
            if (index < startIdx || index > endIdx) {
                this.destroyMesh(index);
            }
        }

        for (let i = startIdx; i <= endIdx; i++) {
            if (!this.activeMeshes.has(i)) {
                const baseX = i * this.currentSpacing; 
                this.buildGameMesh(i, this.gameData[i], baseX);
            }
        }
    }

    destroyMesh(index) {
        const group = this.activeMeshes.get(index);
        if (!group) return;

        this.scene.remove(group);

        group.traverse(child => {
            if (child.isMesh && child.material) {
                if (Array.isArray(child.material)) {
                    child.material.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
                } else {
                    if (child.material.map) child.material.map.dispose(); 
                    child.material.dispose();
                }
            }
        });

        this.activeMeshes.delete(index);
    }

    getSystemConfig(systemName, gameName = "") {
        const sys = (systemName || "").toLowerCase();
        const gName = (gameName || "").toLowerCase();
        
        let config = { 
            aspect: 0.75, type: 'realistic_dvd', caseColor: 0x111111, spineColor: 0x111111, topMargin: 0.015,
            gapMult: 0.75, activeScale: 1.15, baseScale: 0.95, spacing: 5.8,
            transparent: false, opacity: 1.0, customDepth: null
        };

        const isEmulator = gName.includes('pcsx2') || gName.includes('rpcs3') || gName.includes('duckstation') || 
                           gName.includes('vita3k') || gName.includes('visualboyadvance') || gName.includes('dolphin') || 
                           gName.includes('ppsspp') || gName.includes('project64') || gName.includes('retroarch') || 
                           gName.includes('yuzu') || gName.includes('ryujinx') || gName.includes('cemu') || 
                           gName.includes('xenia');

        if (sys.includes('windows') || sys === 'pc' || sys.includes('emulator') || sys === 'default' || isEmulator || sys.includes('playstation 2') || sys === 'ps2' || sys.includes('gamecube') || sys.includes('vr') || sys.includes('virtual reality')) {
            config.aspect = 0.75; config.type = 'realistic_dvd'; config.caseColor = 0x111111;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
        }
        else if (sys.includes('wii u')) {
            config.aspect = 0.75; config.type = 'realistic_dvd'; config.caseColor = 0x009ac7;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
        }
        else if (sys.includes('wii')) {
            config.aspect = 0.75; config.type = 'realistic_dvd'; config.caseColor = 0xffffff;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
        }
        else if (sys.includes('switch') || sys.includes('nintendo switch')) {
            config.aspect = 0.62; config.type = 'realistic_dvd'; config.caseColor = 0xffffff;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.0; 
        }
        else if (sys.includes('3ds')) {
            config.aspect = 1.0; config.type = 'realistic_dvd'; config.caseColor = 0xffffff;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 7.0; config.customDepth = 0.22;
        }
        else if (sys === 'ds' || sys.includes('nintendo ds')) {
            config.aspect = 1.0; config.type = 'realistic_dvd'; config.caseColor = 0x111111;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 7.0; config.customDepth = 0.22;
        }
        else if (sys.includes('xbox 360') || sys === '360') {
            config.aspect = 0.75; config.type = 'realistic_dvd'; config.caseColor = 0x82c815;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
            config.transparent = true; config.opacity = 0.85; 
        }
        else if (sys.includes('xbox')) {
            config.aspect = 0.75; config.type = 'realistic_dvd'; config.caseColor = 0x4e9b11;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
        }
        else if (sys.includes('playstation portable') || sys === 'psp') {
            config.aspect = 0.62; config.type = 'realistic_dvd'; config.caseColor = 0xeeeeee;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.0; 
            config.transparent = true; config.opacity = 0.35; 
        }
        else if (sys.includes('vita')) {
            config.aspect = 0.78; config.type = 'realistic_dvd'; config.caseColor = 0x005ce6;
            config.gapMult = 0.75; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 5.8;
            config.transparent = true; config.opacity = 0.85; 
        }
        else if (sys.includes('playstation 1') || sys === 'ps1') {
            config.aspect = 1.08; config.type = 'jewel'; config.caseColor = 0x888888; config.spineColor = 0x121212;
            config.gapMult = 0.55; config.activeScale = 0.85; config.baseScale = 0.70;
            config.spacing = 7.0;
        } 
        else if (sys.includes('saturn') || sys.includes('sega cd')) {
            config.aspect = 0.80; config.type = 'jewel'; config.caseColor = 0x888888; config.spineColor = 0x121212;
            config.gapMult = 0.65; config.activeScale = 1.05; config.baseScale = 0.85;
            config.spacing = 6.2;
        }
        else if (sys.includes('dreamcast')) {
            config.aspect = 1.08; config.type = 'jewel'; config.caseColor = 0x888888; config.spineColor = 0x121212;
            config.gapMult = 0.55; config.activeScale = 0.85; config.baseScale = 0.70;
            config.spacing = 7.0;
        }
        else if (sys.includes('master system')) {
            config.aspect = 0.68; config.type = 'realistic_dvd'; config.caseColor = 0x111111;
            config.gapMult = 0.80; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 6.5; config.customDepth = 0.28;
        }
        else if (sys.includes('genesis') || sys.includes('mega drive')) {
            config.aspect = 0.72; config.type = 'realistic_dvd'; config.caseColor = 0x111111;
            config.gapMult = 0.80; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 6.5; config.customDepth = 0.28;
        }
        else if (sys.includes('32x')) {
            config.aspect = 0.72; config.type = 'cardboard'; config.caseColor = 0x111111;
            config.gapMult = 0.80; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 6.0; config.customDepth = 0.22;
        }
        else if (sys.includes('game gear') || sys === 'gg') {
            config.aspect = 0.72; config.type = 'cardboard'; config.caseColor = 0xbeb4a5;
            config.gapMult = 0.80; config.activeScale = 1.15; config.baseScale = 0.95;
            config.spacing = 6.0; config.customDepth = 0.22;
        }
        else if (sys.includes('gameboy') || sys.includes('game boy') || sys === 'gb' || sys === 'gbc' || sys === 'gba') {
            config.aspect = 1.0; config.type = 'cardboard'; config.caseColor = 0xbeb4a5; config.spineColor = 0xbeb4a5;
            config.gapMult = 0.60; config.activeScale = 0.90; config.baseScale = 0.75;
            config.spacing = 7.0; 
        }
        else if (sys.includes('snes') || sys.includes('super nintendo')) {
            config.aspect = 1.36; config.type = 'cardboard'; config.caseColor = 0xbeb4a5;
            config.gapMult = 0.50; config.activeScale = 0.75; config.baseScale = 0.60;
            config.spacing = 8.5; 
        }
        else if (sys.includes('nintendo 64') || sys === 'n64') {
            config.aspect = 1.38; config.type = 'cardboard'; config.caseColor = 0xbeb4a5;
            config.gapMult = 0.50; config.activeScale = 0.75; config.baseScale = 0.60;
            config.spacing = 8.8; 
        }
        else if (sys.includes('arcade') || sys.includes('flash')) {
            config.aspect = 1.38; config.type = 'cardboard'; config.caseColor = 0x111111;
            config.gapMult = 0.50; config.activeScale = 0.75; config.baseScale = 0.60;
            config.spacing = 8.8; 
        }
        else if (sys === 'nes' || sys.includes('nintendo entertainment system') || sys.includes(' nes ') || sys.startsWith('nes ')) {
            config.aspect = 0.71; config.type = 'cardboard'; config.caseColor = 0x111111;
            config.gapMult = 0.80; config.activeScale = 1.15; config.baseScale = 0.95; 
            config.spacing = 5.5; 
        }
        else if (sys.includes('playstation 3') || sys === 'ps3') {
            config.aspect = 0.82; config.type = 'realistic_bluray'; config.caseColor = 0xffffff; config.topMargin = 0.16;
            config.gapMult = 0.65; config.activeScale = 1.05; config.baseScale = 0.85;
            config.spacing = 6.2; 
            config.transparent = true; config.opacity = 0.85; 
        }
        else if (sys.includes('playstation 4') || sys === 'ps4') {
            config.aspect = 0.80; config.type = 'realistic_dvd'; config.caseColor = 0x005ce6;
            config.gapMult = 0.80; config.activeScale = 1.05; config.baseScale = 0.85;
            config.spacing = 6.0;
            config.transparent = true; config.opacity = 0.85; 
        }
        else if (sys.includes('movie')) {
            config.aspect = 0.82; config.type = 'realistic_bluray'; config.caseColor = 0x005ce6; config.topMargin = 0.16;
            config.gapMult = 0.65; config.activeScale = 1.05; config.baseScale = 0.85;
            config.spacing = 6.2; 
            config.transparent = true; config.opacity = 0.85; 
        }
        else if (sys.includes('tv')) {
            config.aspect = 0.75; config.type = 'boxset'; config.caseColor = 0x111111; config.innerSpineColor = 0x005ce6;
            config.gapMult = 0.70; config.activeScale = 1.10; config.baseScale = 0.90;
            config.spacing = 7.5; 
        }
        
        return config;
    }

    getCoverGeometry(width, height, depth) {
        if (!this.enableRounding || this.coverRadius <= 0) {
            return new THREE.BoxGeometry(width, height, depth);
        }

        const shape = new THREE.Shape();
        const x = -width / 2;
        const y = -height / 2;
        const radius = this.coverRadius;

        shape.moveTo(x, y + radius);
        shape.lineTo(x, y + height - radius);
        shape.quadraticCurveTo(x, y + height, x + radius, y + height);
        shape.lineTo(x + width - radius, y + height);
        shape.quadraticCurveTo(x + width, y + height, x + width, y + height - radius);
        shape.lineTo(x + width, y + radius);
        shape.quadraticCurveTo(x + width, y, x + width - radius, y);
        shape.lineTo(x + radius, y);
        shape.quadraticCurveTo(x, y, x, y + radius);

        const extrudeSettings = { 
            depth: depth, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.02, bevelThickness: 0.02
        };
        const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
        geometry.center();

        const posAttribute = geometry.attributes.position;
        const uvAttribute = geometry.attributes.uv;
        
        for (let i = 0; i < posAttribute.count; i++) {
            const px = posAttribute.getX(i);
            const py = posAttribute.getY(i);
            uvAttribute.setXY(i, (px + width / 2) / width, (py + height / 2) / height);
        }
        
        return geometry;
    }

    getRealisticCaseGeometry(W, H, D, R_edge, R_spine, CR) {
        const positions = [];
        const normals = [];
        const indices = [];
        const uvs = [];
        let vIdx = 0;

        const addQuadAuto = (p0, p1, p2, p3) => {
            const cb = new THREE.Vector3().subVectors(p2, p0);
            const ab = new THREE.Vector3().subVectors(p1, p0);
            const n = new THREE.Vector3().crossVectors(ab, cb);
            if (n.lengthSq() === 0) n.set(0, 1, 0); else n.normalize();

            positions.push(p0.x, p0.y, p0.z,  p1.x, p1.y, p1.z,  p2.x, p2.y, p2.z,  p3.x, p3.y, p3.z);
            normals.push(n.x, n.y, n.z,  n.x, n.y, n.z,  n.x, n.y, n.z,  n.x, n.y, n.z);
            uvs.push(0,0, 1,0, 0,1, 1,1);
            indices.push(vIdx, vIdx+1, vIdx+2,  vIdx+2, vIdx+1, vIdx+3);
            vIdx += 4;
        };

        const addTriAuto = (p0, p1, p2) => {
            const cb = new THREE.Vector3().subVectors(p2, p0);
            const ab = new THREE.Vector3().subVectors(p1, p0);
            const n = new THREE.Vector3().crossVectors(ab, cb);
            if (n.lengthSq() === 0) n.set(0, 1, 0); else n.normalize();

            positions.push(p0.x, p0.y, p0.z,  p1.x, p1.y, p1.z,  p2.x, p2.y, p2.z);
            normals.push(n.x, n.y, n.z,  n.x, n.y, n.z,  n.x, n.y, n.z);
            uvs.push(0,0, 1,0, 0,1);
            indices.push(vIdx, vIdx+1, vIdx+2);
            vIdx += 3;
        };

        const steps = 12;
        const yLevels = [];
        
        for (let i = 0; i <= steps; i++) {
            const theta = (Math.PI / 2.0) * (1.0 - i / steps);
            yLevels.push({ Y: -H + CR - CR * Math.sin(theta), theta: theta });
        }

        const indentRadius = 0.35;
        const indentSteps = 16;
        for (let i = -indentSteps; i <= indentSteps; i++) {
            const yPos = (i / indentSteps) * indentRadius;
            yLevels.push({ Y: yPos, theta: 0.0 });
        }

        for (let i = 0; i <= steps; i++) {
            const theta = (Math.PI / 2.0) * (i / steps);
            yLevels.push({ Y: H - CR + CR * Math.sin(theta), theta: theta });
        }

        const baseProfile = [];
        baseProfile.push(new THREE.Vector3(-W, 0, -D / 2));
        for (let i = 1; i <= steps; i++) {
            const a = Math.PI - (Math.PI / 2.0) * (i / steps);
            baseProfile.push(new THREE.Vector3(-W + R_spine + R_spine * Math.cos(a), 0, -D / 2 + (D / 2) * Math.sin(a)));
        }
        baseProfile.push(new THREE.Vector3(0, 0, 0));
        baseProfile.push(new THREE.Vector3(W - R_edge, 0, 0));

        for (let i = 1; i <= steps; i++) {
            const a = (Math.PI / 2.0) - (Math.PI / 2.0) * (i / steps);
            baseProfile.push(new THREE.Vector3(W - R_edge + R_edge * Math.cos(a), 0, -R_edge + R_edge * Math.sin(a)));
        }

        const halfGap = 0.002;
        const baseGrooveDepth = 0.006;
        const Z_mid = -D / 2;

        baseProfile.push(new THREE.Vector3(W, 0, Z_mid + halfGap));
        const grooveFrontEdgeIdx = baseProfile.length - 1;
        baseProfile.push(new THREE.Vector3(W - baseGrooveDepth, 0, Z_mid + halfGap));
        const grooveFrontInnerIdx = baseProfile.length - 1;
        baseProfile.push(new THREE.Vector3(W - baseGrooveDepth, 0, Z_mid - halfGap));
        const grooveBackInnerIdx = baseProfile.length - 1;
        baseProfile.push(new THREE.Vector3(W, 0, Z_mid - halfGap));
        const grooveBackEdgeIdx = baseProfile.length - 1;

        baseProfile.push(new THREE.Vector3(W, 0, -D + R_edge));

        for (let i = 1; i <= steps; i++) {
            const a = 0 - (Math.PI / 2.0) * (i / steps);
            baseProfile.push(new THREE.Vector3(W - R_edge + R_edge * Math.cos(a), 0, -D + R_edge + R_edge * Math.sin(a)));
        }
        baseProfile.push(new THREE.Vector3(0, 0, -D));

        baseProfile.push(new THREE.Vector3(-W + R_spine, 0, -D));
        for (let i = 1; i < steps; i++) {
            const a = -Math.PI / 2.0 - (Math.PI / 2.0) * (i / steps);
            baseProfile.push(new THREE.Vector3(-W + R_spine + R_spine * Math.cos(a), 0, -D / 2 + (D / 2) * Math.sin(a)));
        }

        const uCount = baseProfile.length;
        const vCount = yLevels.length;
        const grid = Array(uCount).fill(null).map(() => Array(vCount).fill(null));

        const maxExtraDepth = 0.040;
        const maxExtraGap = 0.022;

        for (let v = 0; v < vCount; v++) {
            const Y = yLevels[v].Y;
            const theta = yLevels[v].theta;
            const shift = CR * (1 - Math.cos(theta));

            let currentDepth = baseGrooveDepth;
            let currentGap = halfGap;

            if (Y >= -indentRadius && Y <= indentRadius) {
                const factor = Math.cos((Y / indentRadius) * (Math.PI / 2.0));
                const smoothFactor = factor * factor; 
                currentDepth = baseGrooveDepth + maxExtraDepth * smoothFactor;
                currentGap = halfGap + maxExtraGap * smoothFactor;
            }

            for (let u = 0; u < uCount; u++) {
                const p = baseProfile[u];
                let x_new = p.x;
                let z_new = p.z;

                if (u === grooveFrontEdgeIdx || u === grooveBackEdgeIdx) {
                    x_new = W - shift;
                    z_new = Z_mid + (u === grooveFrontEdgeIdx ? currentGap : -currentGap);
                } else if (u === grooveFrontInnerIdx || u === grooveBackInnerIdx) {
                    x_new = W - shift - currentDepth;
                    z_new = Z_mid + (u === grooveFrontInnerIdx ? currentGap : -currentGap);
                } else {
                    if (p.x >= W - R_edge) x_new = p.x - shift;
                    else if (p.x <= -W + R_spine) x_new = p.x + shift;
                    else if (p.x > 0) x_new = (p.x / (W - R_edge)) * ((W - R_edge) - shift);
                    else x_new = (p.x / (-W + R_spine)) * ((-W + R_spine) + shift);
                }
                grid[u][v] = new THREE.Vector3(x_new, Y, z_new);
            }
        }

        for (let v = 0; v < vCount - 1; v++) {
            for (let u = 0; u < uCount; u++) {
                const uNext = (u + 1) % uCount;
                addQuadAuto(grid[u][v], grid[uNext][v], grid[u][v + 1], grid[uNext][v + 1]);
            }
        }

        const topInnerRim = Array(uCount).fill(null);
        const topFloorRim = Array(uCount).fill(null);
        const botInnerRim = Array(uCount).fill(null);
        const botFloorRim = Array(uCount).fill(null);

        const shift_top = CR * (1 - Math.cos(Math.PI / 2.0));
        const maxInnerX = (W - R_edge) - shift_top - 0.005;

        for (let u = 0; u < uCount; u++) {
            const pOuterTop = grid[u][vCount - 1];
            const cx = pOuterTop.x;
            const cz = pOuterTop.z;

            let z_inner = Z_mid;
            if (cz > Z_mid + 0.001) z_inner = Z_mid + halfGap;
            else if (cz < Z_mid - 0.001) z_inner = Z_mid - halfGap;

            let x_inner = cx;
            if (x_inner > maxInnerX && cx > 0) x_inner = maxInnerX;

            let depth_y = baseGrooveDepth;
            if (x_inner < -W + R_spine + 0.01) {
                let fade = (x_inner - (-W)) / (R_spine + 0.01);
                if (fade < 0) fade = 0;
                z_inner = Z_mid + (z_inner - Z_mid) * fade;
                depth_y = baseGrooveDepth * fade;
            }

            topInnerRim[u] = new THREE.Vector3(x_inner, H, z_inner);
            topFloorRim[u] = new THREE.Vector3(x_inner, H - depth_y, z_inner);

            const pOuterBot = grid[u][0];
            const cxB = pOuterBot.x;
            const czB = pOuterBot.z;

            let z_innerB = Z_mid;
            if (czB > Z_mid + 0.001) z_innerB = Z_mid + halfGap;
            else if (czB < Z_mid - 0.001) z_innerB = Z_mid - halfGap;

            let x_innerB = cxB;
            if (x_innerB > maxInnerX && cxB > 0) x_innerB = maxInnerX;

            let depth_yB = baseGrooveDepth;
            if (x_innerB < -W + R_spine + 0.01) {
                let fadeB = (x_innerB - (-W)) / (R_spine + 0.01);
                if (fadeB < 0) fadeB = 0;
                z_innerB = Z_mid + (z_innerB - Z_mid) * fadeB;
                depth_yB = baseGrooveDepth * fadeB;
            }

            botInnerRim[u] = new THREE.Vector3(x_innerB, -H, z_innerB);
            botFloorRim[u] = new THREE.Vector3(x_innerB, -H + depth_yB, z_innerB);
        }

        const topCenterFloor = new THREE.Vector3(0, H - baseGrooveDepth, Z_mid);
        const botCenterFloor = new THREE.Vector3(0, -H + baseGrooveDepth, Z_mid);

        for (let u = 0; u < uCount; u++) {
            const uNext = (u + 1) % uCount;
            addQuadAuto(grid[u][vCount - 1], grid[uNext][vCount - 1], topInnerRim[u], topInnerRim[uNext]);
            addQuadAuto(topInnerRim[u], topInnerRim[uNext], topFloorRim[u], topFloorRim[uNext]);
            addTriAuto(topFloorRim[u], topFloorRim[uNext], topCenterFloor);

            addQuadAuto(grid[uNext][0], grid[u][0], botInnerRim[uNext], botInnerRim[u]);
            addQuadAuto(botInnerRim[uNext], botInnerRim[u], botFloorRim[uNext], botFloorRim[u]);
            addTriAuto(botFloorRim[uNext], botFloorRim[u], botCenterFloor);
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        
        const centerOffset = new THREE.Vector3();
        geo.boundingBox.getCenter(centerOffset);
        geo.translate(-centerOffset.x, -centerOffset.y, -centerOffset.z);

        return geo;
    }

    getGeometries(config) {
        const key = `${config.type}_${config.aspect}`;
        if (this.geometryCache.has(key)) return this.geometryCache.get(key);

        const W = config.aspect;
        const H = 1.0;

        if (config.type === 'jewel') {
            const jewelD = 0.22; 
            const hingeWidth = 0.28;
            
            const caseGeo = new THREE.BoxGeometry(W * 2, H * 2, jewelD);
            const trayGeo = new THREE.BoxGeometry((W * 2) - 0.02, (H * 2) - 0.04, jewelD - 0.06);
            const hingeGeo = new THREE.BoxGeometry(hingeWidth, (H * 2) - 0.02, jewelD - 0.02);

            const coverW = (W * 2) - hingeWidth - 0.02;
            const coverH = (H * 2) - 0.04;
            const coverGeo = new THREE.PlaneGeometry(coverW, coverH);

            const geos = {
                caseGeo, coverGeo, trayGeo, hingeGeo,
                coverX: -W + hingeWidth + (coverW / 2.0) + 0.005,
                coverY: 0,
                coverZ: (jewelD / 2.0) - 0.015,
                hingeX: -W + (hingeWidth / 2.0) + 0.005,
                W: W, H: H, D: jewelD, type: 'jewel'
            };
            
            this.geometryCache.set(key, geos);
            return geos;
        }

        if (config.type === 'boxset') {
            const boxD = 0.65;
            const caseGeo = new THREE.BoxGeometry(W * 2, H * 2, boxD);
            
            const coverW = (W * 2) - 0.01;
            const coverH = (H * 2) - 0.01;
            const coverGeo = new THREE.PlaneGeometry(coverW, coverH);

            const spineCount = 6; 
            const spineZGap = boxD / spineCount;
            const dvdSpineGeo = new THREE.BoxGeometry(0.06, (H * 2) - 0.04, spineZGap - 0.015);

            const geos = {
                caseGeo, coverGeo, dvdSpineGeo, spineCount, spineZGap,
                coverX: 0,
                coverY: 0,
                coverZ: (boxD / 2.0) + 0.005,
                W: W, H: H, D: boxD, type: 'boxset'
            };
            
            this.geometryCache.set(key, geos);
            return geos;
        }

        const D = config.customDepth ? config.customDepth : (config.type === 'cardboard' ? (config.aspect < 1.0 ? 0.22 : 0.40) : 0.12);
        
        let flatLeft, flatRight, flatTop, flatBottom;
        let R_edge = 0.015; 
        const R_spine = 0.03; 
        let CR = 0.03;

        if (config.type === 'realistic_bluray') {
            CR = 0.08; 
            R_edge = 0.025;
        }

        if (config.type === 'cardboard') {
            flatTop = 0.99; flatBottom = -0.99;
            flatLeft = -W + 0.01; flatRight = W - 0.01;
        } else {
            const margin = config.topMargin > 0 ? config.topMargin : 0;
            flatTop = 1.0 - margin - 0.02;
            flatBottom = -1.0 + CR + 0.02;
            flatLeft = -W + R_spine + 0.02;
            flatRight = W - R_edge - 0.02;
        }

        let caseGeo;
        if (config.type === 'realistic_dvd' || config.type === 'realistic_bluray') {
            caseGeo = this.getRealisticCaseGeometry(W, H, D, R_edge, R_spine, CR);
        } else if (config.type === 'rounded' || config.type === 'dvd') {
            caseGeo = this.getCoverGeometry(W * 2, H * 2, D);
        } else {
            caseGeo = new THREE.BoxGeometry(W * 2, H * 2, D);
        }

        const coverW = flatRight - flatLeft;
        const coverH = flatTop - flatBottom;
        const coverGeo = new THREE.PlaneGeometry(coverW, coverH);
        
        let coverZ = (D / 2.0) + 0.005;
        if (config.type === 'rounded' || config.type === 'dvd' || config.type === 'realistic_dvd' || config.type === 'realistic_bluray') {
            coverZ = (D / 2.0) + 0.022; 
        }

        const geos = {
            caseGeo, coverGeo, spineGeo: null,
            coverX: (flatRight + flatLeft) / 2.0,
            coverY: (flatTop + flatBottom) / 2.0,
            coverZ: coverZ,
            W: W, H: H, D: D, type: config.type
        };

        this.geometryCache.set(key, geos);
        return geos;
    }

    buildGameMesh(index, game, baseX) {
        const config = this.getSystemConfig(game.system, game.name);
        
        const fallbackCover = '\\Images\\NXEDashboard\\GridBackgrounds\\DefaultCover.png';
        const finalCoverUrl = (game.coverUrl && game.coverUrl.trim() !== '') ? game.coverUrl : fallbackCover;
        
        const texture = this.textureLoader.load(finalCoverUrl);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.generateMipmaps = false; 
        texture.minFilter = THREE.LinearFilter;

        const group = new THREE.Group();
        group.position.set(index > this.currentIndex ? 50 : -50, this.meshBaseY, -20);
        group.userData = { index: index, baseX: baseX, config: config };

        const geos = this.getGeometries(config);

        if (geos.type === 'jewel') {
            const glassMat = new THREE.MeshStandardMaterial({ 
                color: 0xeeeeee, metalness: 0.8, roughness: 0.1, 
                transparent: true, opacity: 0.25, depthWrite: false 
            });
            const caseMesh = new THREE.Mesh(geos.caseGeo, glassMat);
            group.add(caseMesh);

            const trayMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
            const trayMesh = new THREE.Mesh(geos.trayGeo, trayMat);
            group.add(trayMesh);

            const hingeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
            const hingeMesh = new THREE.Mesh(geos.hingeGeo, hingeMat);
            hingeMesh.position.set(geos.hingeX, 0, 0);
            group.add(hingeMesh);

            const coverMatParams = { color: texture ? 0xffffff : 0x222222, roughness: 0.5 };
            if (texture) coverMatParams.map = texture;
            const coverMat = new THREE.MeshStandardMaterial(coverMatParams);
            const coverMesh = new THREE.Mesh(geos.coverGeo, coverMat);
            coverMesh.position.set(geos.coverX, geos.coverY, geos.coverZ);
            group.add(coverMesh);

            if (this.enableReflections) {
                const reflectGroup = new THREE.Group();

                const reflectGlassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, opacity: 0.1, transparent: true, depthWrite: false });
                const reflectCase = new THREE.Mesh(geos.caseGeo, reflectGlassMat);
                reflectGroup.add(reflectCase);

                const reflectSolidMat = new THREE.MeshStandardMaterial({ color: 0x111111, opacity: 0.15, transparent: true, depthWrite: false });
                
                const reflectTray = new THREE.Mesh(geos.trayGeo, reflectSolidMat);
                reflectGroup.add(reflectTray);

                const reflectHinge = new THREE.Mesh(geos.hingeGeo, reflectSolidMat);
                reflectHinge.position.set(geos.hingeX, 0, 0);
                reflectGroup.add(reflectHinge);

                const refCovParams = { color: texture ? 0xffffff : 0x222222, opacity: 0.15, transparent: true, depthWrite: false };
                if (texture) refCovParams.map = texture;
                const reflectCoverMat = new THREE.MeshStandardMaterial(refCovParams);
                const reflectCover = new THREE.Mesh(geos.coverGeo, reflectCoverMat);
                reflectCover.position.set(geos.coverX, geos.coverY, geos.coverZ);
                reflectGroup.add(reflectCover);

                reflectGroup.position.set(0, -geos.H * 2.0 - 0.05, 0); 
                reflectGroup.scale.y = -1; 
                group.add(reflectGroup);
            }
        } else if (geos.type === 'boxset') {
            const slipcaseMat = new THREE.MeshStandardMaterial({ 
                color: config.caseColor, 
                roughness: 0.9,
                transparent: config.transparent,
                opacity: config.opacity
            });
            const caseMesh = new THREE.Mesh(geos.caseGeo, slipcaseMat);
            group.add(caseMesh);

            const coverMatParams = { color: texture ? 0xffffff : 0x222222, roughness: 0.3 };
            if (texture) coverMatParams.map = texture;
            const coverMat = new THREE.MeshStandardMaterial(coverMatParams);
            const coverMesh = new THREE.Mesh(geos.coverGeo, coverMat);
            coverMesh.position.set(geos.coverX, geos.coverY, geos.coverZ);
            group.add(coverMesh);

            const innerSpineMat = new THREE.MeshStandardMaterial({ 
                color: config.innerSpineColor || config.caseColor, 
                roughness: 0.8,
                transparent: config.transparent,
                opacity: config.opacity
            });

            const spineGroup = new THREE.Group();
            const startZ = -geos.D / 2.0 + (geos.spineZGap / 2.0);
            
            for (let i = 0; i < geos.spineCount; i++) {
                const zPos = startZ + (i * geos.spineZGap);
                
                const sp = new THREE.Mesh(geos.dvdSpineGeo, innerSpineMat);
                sp.position.set(geos.W + 0.01, 0, zPos);
                spineGroup.add(sp);
            }
            group.add(spineGroup);

            if (this.enableReflections) {
                const reflectGroup = new THREE.Group();

                const reflectSlipcaseMat = new THREE.MeshStandardMaterial({ color: config.caseColor, opacity: 0.15, transparent: true, depthWrite: false });
                const reflectCase = new THREE.Mesh(geos.caseGeo, reflectSlipcaseMat);
                reflectGroup.add(reflectCase);

                const refCovParams = { color: texture ? 0xffffff : 0x222222, opacity: 0.15, transparent: true, depthWrite: false };
                if (texture) refCovParams.map = texture;
                const reflectCoverMat = new THREE.MeshStandardMaterial(refCovParams);
                const reflectCover = new THREE.Mesh(geos.coverGeo, reflectCoverMat);
                reflectCover.position.set(geos.coverX, geos.coverY, geos.coverZ);
                reflectGroup.add(reflectCover);

                const reflectInnerSpineMat = new THREE.MeshStandardMaterial({ color: config.innerSpineColor || config.caseColor, opacity: 0.15, transparent: true, depthWrite: false });
                const reflectSpineGroup = new THREE.Group();
                
                for (let i = 0; i < geos.spineCount; i++) {
                    const zPos = startZ + (i * geos.spineZGap);
                    const sp = new THREE.Mesh(geos.dvdSpineGeo, reflectInnerSpineMat);
                    sp.position.set(geos.W + 0.01, 0, zPos);
                    reflectSpineGroup.add(sp);
                }
                reflectGroup.add(reflectSpineGroup);

                reflectGroup.position.set(0, -geos.H * 2.0 - 0.05, 0); 
                reflectGroup.scale.y = -1; 
                group.add(reflectGroup);
            }
        } else {
            const plasticMat = new THREE.MeshStandardMaterial({ 
                color: config.caseColor, 
                roughness: 0.8,
                transparent: config.transparent,
                opacity: config.opacity
            });
            const caseMesh = new THREE.Mesh(geos.caseGeo, plasticMat);
            group.add(caseMesh);

            const coverMatParams = { color: texture ? 0xffffff : 0x222222, roughness: 0.3 };
            if (texture) coverMatParams.map = texture;
            const coverMat = new THREE.MeshStandardMaterial(coverMatParams);
            const coverMesh = new THREE.Mesh(geos.coverGeo, coverMat);
            coverMesh.position.set(geos.coverX, geos.coverY, geos.coverZ);
            group.add(coverMesh);

            if (geos.spineGeo) {
                const spineMat = new THREE.MeshStandardMaterial({ color: config.spineColor, roughness: 0.9 });
                const spineMesh = new THREE.Mesh(geos.spineGeo, spineMat);
                spineMesh.position.set(-geos.W + (0.22/2), 0, 0);
                group.add(spineMesh);
            }

            if (this.enableReflections) {
                const reflectGroup = new THREE.Group();

                const reflectPlasticMat = new THREE.MeshStandardMaterial({
                    color: config.caseColor, opacity: 0.15, transparent: true, depthWrite: false
                });
                const reflectCase = new THREE.Mesh(geos.caseGeo, reflectPlasticMat);
                reflectGroup.add(reflectCase);

                const refCovParams = { color: texture ? 0xffffff : 0x222222, opacity: 0.15, transparent: true, depthWrite: false };
                if (texture) refCovParams.map = texture;
                const reflectCoverMat = new THREE.MeshStandardMaterial(refCovParams);
                const reflectCover = new THREE.Mesh(geos.coverGeo, reflectCoverMat);
                reflectCover.position.set(geos.coverX, geos.coverY, geos.coverZ);
                reflectGroup.add(reflectCover);

                if (geos.spineGeo) {
                    const reflectSpineMat = new THREE.MeshStandardMaterial({
                        color: config.spineColor, opacity: 0.15, transparent: true, depthWrite: false
                    });
                    const reflectSpine = new THREE.Mesh(geos.spineGeo, reflectSpineMat);
                    reflectSpine.position.set(-geos.W + (0.22/2), 0, 0);
                    reflectGroup.add(reflectSpine);
                }

                reflectGroup.position.set(0, -geos.H * 2.0 - 0.05, 0); 
                reflectGroup.scale.y = -1; 
                group.add(reflectGroup);
            }
        }

        group.scale.setScalar(this.globalScale);
        group.position.x = baseX;
        group.position.y = this.meshBaseY;

        this.scene.add(group);
        this.activeMeshes.set(index, group);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        if (this.gameData.length > 0) {
            const targetMeshX = this.currentIndex * this.currentSpacing;
            this.targetCameraX = targetMeshX;
            this.targetCameraY = this.cameraBaseY;
            this.targetCameraZ = 14;

            this.camera.position.x += (this.targetCameraX - this.camera.position.x) * 0.1;
            this.camera.position.y += (this.targetCameraY - this.camera.position.y) * 0.1;
            this.camera.position.z += (this.targetCameraZ - this.camera.position.z) * 0.1;
        }

        const styleStr = this.currentStyle.toLowerCase();

        this.activeMeshes.forEach((mesh, index) => {
            const dist = mesh.userData.baseX - this.camera.position.x;
            const indexDist = index - this.currentIndex; 
            const config = mesh.userData.config;
            
            let targetY = this.meshBaseY;
            let targetZ = 0;
            let targetRotX = 0;
            let targetRotY = 0;
            let targetRotZ = 0;
            let targetScale = 1.0;

            if (styleStr.includes('aurora-inward') || styleStr.includes('aurora (inward)')) {
                if (index === this.currentIndex) {
                    mesh.position.x = mesh.userData.baseX;
                    targetZ = 0;
                    targetRotY = 0;
                } else {
                    targetZ = -Math.abs(dist) * 0.8;
                    targetRotY = dist > 0 ? -1.2 : 1.2;
                    
                    let inwardPull = 1.5;
                    if (config.aspect > 1.3) {
                        inwardPull = 0.3;
                    } else if (config.aspect > 1.0) {
                        inwardPull = 0.8; 
                    }
                    
                    mesh.position.x = mesh.userData.baseX - (Math.sign(dist) * inwardPull);
                }
            }
            else if (styleStr.includes('aurora')) {
                mesh.position.x = mesh.userData.baseX;
                targetZ = -Math.abs(dist) * 0.8;
                targetRotY = -dist * 0.15;
            }
            else if (styleStr.includes('carousel')) {
                const normalized = dist / this.currentSpacing;
                mesh.position.x = this.camera.position.x + (normalized * 2.5); 
                targetY = this.meshBaseY - Math.abs(normalized) * 1.5; 
                targetZ = -Math.abs(normalized) * 3; 
                targetRotY = 0;
            }
            else if (styleStr.includes('rolodex')) {
                const normalized = dist / this.currentSpacing;
                mesh.position.x = this.camera.position.x + (normalized * 2.5); 
                targetY = this.meshBaseY - Math.abs(normalized) * 1.5; 
                targetZ = -Math.abs(normalized) * 3; 
            }
            else if (styleStr.includes('pyramid')) {
                const normalized = dist / this.currentSpacing;
                mesh.position.x = mesh.userData.baseX;
                targetY = this.meshBaseY - Math.abs(normalized) * 2; 
                targetZ = -Math.abs(normalized) * 2; 
            }
            else if (styleStr.includes('flock')) {
                mesh.position.x = mesh.userData.baseX;
                targetY = this.meshBaseY + Math.sin(dist * 0.3) * 2.5; 
                targetZ = Math.cos(dist * 0.3) * 4 - 6; 
                targetRotX = Math.sin(dist * 0.3) * 0.3; 
                targetRotZ = Math.cos(dist * 0.3) * 0.1; 
                if (index !== this.currentIndex) targetY += (index % 2 === 0 ? 0.5 : -0.5);
            }
            else if (styleStr.includes('spiral')) {
                const spiralAngle = dist * 0.2;
                mesh.position.x = this.camera.position.x + dist; 
                targetY = this.meshBaseY + Math.sin(spiralAngle) * 5;
                targetZ = Math.cos(spiralAngle) * 5 - 8;
                targetRotX = spiralAngle; 
            }
            else if (styleStr.includes('linear')) {
                mesh.position.x = mesh.userData.baseX;
                targetScale = (index === this.currentIndex) ? 1.0 : 0.75; 
                targetZ = (index === this.currentIndex) ? 3.0 : 0;
            } 
            else { 
                const nxeScaleFactor = 0.75;
                const caseWidth = config.aspect * 2.0 * this.globalScale;
                const activeGap = caseWidth * config.gapMult * nxeScaleFactor;
                const tailGap = caseWidth * 0.50 * nxeScaleFactor;
                
                const leftAlignAnchor = -6.75; 
                targetY = this.meshBaseY - 0.2; 

                if (indexDist === 0) {
                    mesh.position.x = this.camera.position.x + leftAlignAnchor; 
                    targetZ = 0.5; 
                    targetScale = config.activeScale * nxeScaleFactor;
                } else if (indexDist > 0) {
                    targetScale = config.baseScale * Math.pow(0.92, indexDist - 1) * nxeScaleFactor;
                    let offsetX = activeGap; 
                    if (indexDist > 1) {
                        for (let j = 2; j <= indexDist; j++) offsetX += tailGap * Math.pow(0.92, j - 2);
                    }
                    mesh.position.x = this.camera.position.x + leftAlignAnchor + offsetX;
                    targetZ = -indexDist * 0.15;
                } else {
                    mesh.position.x = this.camera.position.x - 20; 
                    targetZ = -5;
                    targetScale = config.baseScale * nxeScaleFactor;
                }
            }

            const finalScale = targetScale * this.globalScale;

            mesh.position.y += (targetY - mesh.position.y) * 0.12;
            mesh.position.z += (targetZ - mesh.position.z) * 0.12;
            
            mesh.rotation.x += (targetRotX - mesh.rotation.x) * 0.12;
            mesh.rotation.y += (targetRotY - mesh.rotation.y) * 0.12;
            mesh.rotation.z += (targetRotZ - mesh.rotation.z) * 0.12;
            
            mesh.scale.setScalar( mesh.scale.x + (finalScale - mesh.scale.x) * 0.12 );
            
            mesh.renderOrder = -Math.abs(mesh.position.z);
        });

        this.renderer.render(this.scene, this.camera);
    }
}

window.nxeCoverflow = new NxeCoverflowEngine();
window.loadNxeGames = (json, style) => window.nxeCoverflow.loadGames(json, style);
window.setNxeIndex = (idx) => window.nxeCoverflow.setSelectedIndex(idx);