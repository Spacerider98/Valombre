// Procedural 3D world: Village Hub + Multi-room Dungeon + Colliders + Interactables

function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function buildWorld(scene, quality = 'med') {
  const world = {
    colliders: [], // { id?, minX, maxX, minZ, maxZ, active }
    gates: {},     // id -> { mesh, collider, open, targetY, closedY }
    torches: [],   // { light, flame, baseIntensity, phase }
    crystals: [],  // floating/pulsing crystals
    npcs: [],      // { id, name, role, x, z, mesh, interactRadius }
    chests: [],    // { id, x, z, mesh, lid, opened, reward }
    levers: [],    // { id, x, z, mesh, handle, pulled, label, onPull }
    relics: [],    // { id, x, z, mesh, collected }
    altar: null,   // { x, z, mesh, crystal, used }
    embers: null,
    emberData: [],
    floorMeshes: [],
    disposeList: [],
  };

  // Procedural textures
  const grassTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1d2d29';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 2 + Math.random() * 6;
      ctx.fillStyle = Math.random() > 0.35 ? 'rgba(46,74,60,0.45)' : 'rgba(26,42,38,0.5)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = 'rgba(46,230,214,0.06)';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 10, 8);

  const stoneTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#262f38';
    ctx.fillRect(0, 0, w, h);
    const rows = 4, cols = 4;
    const rw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 34 + Math.floor(Math.random() * 16);
        ctx.fillStyle = `rgb(${shade}, ${shade + 7}, ${shade + 14})`;
        ctx.fillRect(c * rw + off + 2, r * rh + 2, rw - 4, rh - 4);
      }
    }
    // subtle moss
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = 'rgba(55,110,92,0.12)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 5, 5);
    }
  }, 6, 6);

  const wallTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1b222a';
    ctx.fillRect(0, 0, w, h);
    const rows = 6, cols = 3;
    const rw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const v = 42 + Math.floor(Math.random() * 20);
        ctx.fillStyle = `rgb(${v}, ${v + 8}, ${v + 12})`;
        ctx.fillRect(c * rw + off + 2, r * rh + 2, rw - 4, rh - 4);
      }
    }
    // moss band at bottom
    const g = ctx.createLinearGradient(0, h * 0.65, 0, h);
    g.addColorStop(0, 'rgba(38,94,76,0)');
    g.addColorStop(1, 'rgba(38,94,76,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  }, 3, 1.5);

  const plazaTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#334047';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(46,230,214,0.18)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 22 + i * 20, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 1, 1);

  world.disposeList.push(grassTex, stoneTex, wallTex, plazaTex);

  // Shared materials
  const matGrass = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.05 });
  const matDungeonFloor = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85, metalness: 0.1 });
  const matWall = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.08 });
  const matArch = new THREE.MeshStandardMaterial({ color: 0x3b4852, roughness: 0.78, metalness: 0.15 });
  const matPillar = new THREE.MeshStandardMaterial({ color: 0x33404a, roughness: 0.8, metalness: 0.12 });
  const matWood = new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.9 });
  const matRoof = new THREE.MeshStandardMaterial({ color: 0x243b42, roughness: 0.85 });
  const matCyan = new THREE.MeshStandardMaterial({ color: 0x2ee6d6, emissive: 0x16a39a, emissiveIntensity: 0.9, roughness: 0.25 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xb87a00, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.65 });
  const matFlame = new THREE.MeshBasicMaterial({ color: 0xffa64d });
  const matBossRune = new THREE.MeshBasicMaterial({ color: 0x9b6bff, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x1e4d41, roughness: 0.9 });
  const matRock = new THREE.MeshStandardMaterial({ color: 0x3c464e, roughness: 0.92 });

  const enableShadows = quality === 'high';

  // Helper: add wall mesh + AABB collider
  function addWall(x, z, w, d, h = 5.4, mat = matWall, id = null) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h / 2, z);
    mesh.receiveShadow = true;
    if (enableShadows) mesh.castShadow = true;
    scene.add(mesh);
    const col = { id, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, active: true };
    world.colliders.push(col);
    return { mesh, col };
  }

  function addFloor(x, z, w, d, mat, y = 0) {
    const geo = new THREE.PlaneGeometry(w, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    world.floorMeshes.push(mesh);
    return mesh;
  }

  function addPillar(x, z, radius = 0.85, h = 5.6, crystalTop = false) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.2, 0.7, radius * 2.2), matArch);
    base.position.y = 0.35;
    g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius * 0.92, h, 8), matPillar);
    shaft.position.y = h / 2;
    if (enableShadows) shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.1, 0.5, radius * 2.1), matArch);
    cap.position.y = h;
    g.add(cap);
    if (crystalTop) {
      const crys = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), matCyan);
      crys.position.y = h + 0.7;
      g.add(crys);
      world.crystals.push({ mesh: crys, baseY: h + 0.7, phase: Math.random() * 6 });
    }
    g.position.set(x, 0, z);
    scene.add(g);
    world.colliders.push({
      minX: x - radius * 0.95, maxX: x + radius * 0.95,
      minZ: z - radius * 0.95, maxZ: z + radius * 0.95,
      active: true,
    });
  }

  function addTorch(x, z, y = 2.6, color = 0xff9638, dist = 12) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, y, 6), matWood);
    post.position.y = y / 2;
    g.add(post);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.25, 6), matArch);
    cup.position.y = y;
    g.add(cup);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color }));
    flame.position.y = y + 0.3;
    g.add(flame);
    g.position.set(x, 0, z);
    scene.add(g);

    const addLight = quality !== 'low' || world.torches.length < 4;
    let light = null;
    if (addLight && world.torches.length < (quality === 'high' ? 14 : quality === 'med' ? 9 : 4)) {
      light = new THREE.PointLight(color, 1.85, dist, 1.7);
      light.position.set(x, y + 0.55, z);
      scene.add(light);
    }
    world.torches.push({ light, flame, baseIntensity: 1.85, phase: Math.random() * 10 });
  }

  function addTree(x, z, scale = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.34 * scale, 2.2 * scale, 6), matWood);
    trunk.position.y = 1.1 * scale;
    g.add(trunk);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.7 * scale, 3.0 * scale, 7), matLeaf);
    c1.position.y = 3.1 * scale;
    g.add(c1);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.25 * scale, 2.4 * scale, 7), matLeaf);
    c2.position.y = 4.6 * scale;
    g.add(c2);
    g.position.set(x, 0, z);
    scene.add(g);
    world.colliders.push({
      minX: x - 0.55 * scale, maxX: x + 0.55 * scale,
      minZ: z - 0.55 * scale, maxZ: z + 0.55 * scale,
      active: true,
    });
  }

  function addHouse(x, z, rotY = 0) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.4, 4.4), matArch);
    body.position.y = 1.7;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), matRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.5;
    g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.2), matWood);
    door.position.set(0, 1.0, 2.22);
    g.add(door);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.15), new THREE.MeshBasicMaterial({ color: 0xffc86b }));
    win.position.set(-1.6, 1.9, 2.22);
    g.add(win);
    const win2 = win.clone();
    win2.position.x = 1.6;
    g.add(win2);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    world.colliders.push({ minX: x - 3.0, maxX: x + 3.0, minZ: z - 2.6, maxZ: z + 2.6, active: true });
  }

  function addRock(x, z, s = 1) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), matRock);
    r.position.set(x, s * 0.55, z);
    r.rotation.set(Math.random(), Math.random(), Math.random());
    scene.add(r);
    if (s > 0.7) {
      world.colliders.push({ minX: x - s * 0.85, maxX: x + s * 0.85, minZ: z - s * 0.85, maxZ: z + s * 0.85, active: true });
    }
  }

  function addGate(id, x, z, w, h, d, color = 0x2ee6d6, startOpen = false) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x22303c, emissive: color, emissiveIntensity: 0.45, roughness: 0.4, metalness: 0.5,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, startOpen ? h + 2.5 : h / 2, z);
    scene.add(mesh);
    const col = { id, minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, active: !startOpen };
    world.colliders.push(col);
    world.gates[id] = { mesh, col, open: startOpen, closedY: h / 2, openY: h + 2.5, targetY: startOpen ? h + 2.5 : h / 2 };
  }

  function makeNPC(id, name, role, x, z, cloakColor, accentColor) {
    const g = new THREE.Group();
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 1.5, 8), new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.7 }));
    robe.position.y = 0.75;
    g.add(robe);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.6 }));
    head.position.y = 1.75;
    g.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.55, 7), new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.6 }));
    hat.position.y = 2.15;
    g.add(hat);
    // Floating quest diamond indicator
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: accentColor }));
    marker.position.y = 2.85;
    g.add(marker);
    // Soft ground ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.05, 24),
      new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    g.position.set(x, 0, z);
    scene.add(g);
    world.npcs.push({ id, name, role, x, z, mesh: g, marker, interactRadius: 3.1 });
  }

  function makeChest(id, x, z, reward, isGold = false) {
    const g = new THREE.Group();
    const baseMat = isGold ? matGold : matWood;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 0.85), baseMat);
    base.position.y = 0.325;
    g.add(base);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.12, 0.9), matGold);
    trim.position.y = 0.62;
    g.add(trim);
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.65, -0.42);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 0.85), baseMat);
    lid.position.set(0, 0.17, 0.42);
    lidPivot.add(lid);
    g.add(lidPivot);
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.92, 20),
      new THREE.MeshBasicMaterial({ color: isGold ? 0xffd166 : 0x2ee6d6, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.04;
    g.add(glow);

    g.position.set(x, 0, z);
    scene.add(g);
    world.chests.push({ id, x, z, mesh: g, lid: lidPivot, glow, opened: false, reward, interactRadius: 2.6 });
  }

  function makeLever(id, x, z, label, onPull) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.8), matArch);
    base.position.y = 0.175;
    g.add(base);
    const handlePivot = new THREE.Group();
    handlePivot.position.y = 0.35;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 6), matPillar);
    rod.position.y = 0.52;
    handlePivot.add(rod);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xff5a5a, emissive: 0xcc2222, emissiveIntensity: 0.9 })
    );
    orb.position.y = 1.05;
    handlePivot.add(orb);
    handlePivot.rotation.z = -0.45;
    g.add(handlePivot);
    g.position.set(x, 0, z);
    scene.add(g);
    world.levers.push({ id, x, z, mesh: g, handle: handlePivot, orb, pulled: false, label, onPull, interactRadius: 2.7 });
  }

  function makeRelic(id, x, z) {
    const g = new THREE.Group();
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: 0x6bffef, emissive: 0x2ee6d6, emissiveIntensity: 1.2, roughness: 0.15 })
    );
    crystal.position.y = 1.2;
    g.add(crystal);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x2ee6d6, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);
    g.position.set(x, 0, z);
    scene.add(g);
    world.relics.push({ id, x, z, mesh: g, crystal, collected: false, interactRadius: 2.5 });
  }

  // =========================================================================
  // 1. OUTDOOR VILLAGE HUB (South: z from 4 to 36)
  // =========================================================================
  addFloor(0, 20, 56, 36, matGrass, 0);
  // Central plaza disc
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(7.2, 24), new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.85 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.03, 19);
  plaza.receiveShadow = true;
  scene.add(plaza);
  // Path to dungeon
  addFloor(0, 9.5, 5.4, 11.5, matDungeonFloor, 0.02);

  // Central bioluminescent crystal fountain
  const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.7, 10), matArch);
  fountainBase.position.set(0, 0.35, 19);
  scene.add(fountainBase);
  const bigCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), matCyan);
  bigCrystal.position.set(0, 1.9, 19);
  scene.add(bigCrystal);
  world.crystals.push({ mesh: bigCrystal, baseY: 1.9, phase: 0 });
  world.colliders.push({ minX: -2.0, maxX: 2.0, minZ: 17.0, maxZ: 21.0, active: true });

  // Village houses
  addHouse(-15, 22, 0.55);
  addHouse(15, 24, -0.5);
  addHouse(-14, 11, 0.9);

  // Village torches
  addTorch(-4.2, 19, 2.4, 0xff9638, 12);
  addTorch(4.2, 19, 2.4, 0xff9638, 12);
  addTorch(-3.6, 5.5, 2.7, 0x2ee6d6, 13);
  addTorch(3.6, 5.5, 2.7, 0x2ee6d6, 13);

  // Trees & rocks around perimeter
  [
    [-21, 10, 1.2], [-20, 29, 1.4], [-9, 32, 1.1], [2, 33, 1.3],
    [12, 32, 1.1], [21, 29, 1.3], [21, 15, 1.2], [18, 9, 1.0],
    [-19, 17, 1.0], [10, 10, 0.95],
  ].forEach(([tx, tz, sc]) => addTree(tx, tz, sc));

  addRock(-11, 26, 0.95);
  addRock(8, 28, 1.1);
  addRock(-6, 9, 0.85);
  addRock(7, 8, 0.9);

  // Soft boundary walls around village
  addWall(0, 35, 50, 2, 2.2, matRock);
  addWall(-24, 19.5, 2, 31, 2.2, matRock);
  addWall(24, 19.5, 2, 31, 2.2, matRock);
  // Village north boundary flanking dungeon entrance (x: -3..3 open)
  addWall(-13.5, 4, 21, 2, 5.8, matWall);
  addWall(13.5, 4, 21, 2, 5.8, matWall);

  // Dungeon entrance archway lintel
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.5, 2.6), matArch);
  lintel.position.set(0, 5.2, 4);
  scene.add(lintel);
  const archGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), matCyan);
  archGem.position.set(0, 5.9, 5.1);
  scene.add(archGem);
  world.crystals.push({ mesh: archGem, baseY: 5.9, phase: 1.5 });

  // 3 Interactive NPCs
  makeNPC('blacksmith', 'Forgeron Torin', 'Marchand & Forgeron', -9, 16, 0x5c3626, 0xff9638);
  makeNPC('sage', 'Sage Élaria', 'Quête Principale & Reliques', 0, 13, 0x1e4c5c, 0x2ee6d6);
  makeNPC('villager', 'Mara la Cueilleuse', 'Quêtes Secondaires', 9, 17, 0x2f5438, 0xffd166);

  // =========================================================================
  // 2. ROOM 1: HALL D'ENTRÉE (x: -12..12, z: -16..4)
  // =========================================================================
  addFloor(0, -6, 26, 22, matDungeonFloor, 0);
  addWall(-12.5, -6, 1.5, 22, 5.8);
  addWall(12.5, -6, 1.5, 22, 5.8);
  // North wall with doorway x: -3..3
  addWall(-8, -16, 10, 1.5, 5.8);
  addWall(8, -16, 10, 1.5, 5.8);
  addPillar(-6.5, -2, 0.75, 5.4, true);
  addPillar(6.5, -2, 0.75, 5.4, true);
  addPillar(-6.5, -10.5, 0.75, 5.4, false);
  addPillar(6.5, -10.5, 0.75, 5.4, false);
  addTorch(-9, -6, 2.5, 0xff9638, 12);
  addTorch(9, -6, 2.5, 0xff9638, 12);

  makeChest('chest_hall', -8.8, -12.5, { gold: 45, potions: 1 }, false);
  makeRelic('relic_1', 9.0, -12.2);

  // =========================================================================
  // 3. ROOM 2: SALLE DES LEVIERS (x: -14..14, z: -38..-16)
  // =========================================================================
  addFloor(0, -27, 30, 23, matDungeonFloor, 0);
  addWall(-14.5, -27, 1.5, 23, 5.8);
  // East wall with secret doorway z: -31..-25
  addWall(14.5, -20.5, 1.5, 9, 5.8);
  addWall(14.5, -34.5, 1.5, 7, 5.8);
  // North wall with rune gate doorway x: -3..3
  addWall(-8.8, -38, 11.6, 1.5, 5.8);
  addWall(8.8, -38, 11.6, 1.5, 5.8);

  addPillar(-8, -22, 0.75, 5.4);
  addPillar(8, -22, 0.75, 5.4);
  addPillar(-8, -32, 0.75, 5.4, true);
  addPillar(8, -32, 0.75, 5.4, true);
  addTorch(-11, -27, 2.5, 0x2ee6d6, 13);
  addTorch(11, -27, 2.5, 0x2ee6d6, 13);

  // Rune Gate north (opens when levers A & B pulled)
  addGate('rune_gate', 0, -38, 6.2, 5.2, 0.9, 0x2ee6d6, false);
  // Secret Gate east (opens when lever C pulled)
  addGate('secret_gate', 14.5, -28, 0.9, 5.2, 6.2, 0xffd166, false);

  makeLever('lever_a', -5.5, -21, 'Levier du Nord-Ouest', null);
  makeLever('lever_b', 5.5, -21, 'Levier du Nord-Est', null);
  makeLever('lever_c', 11.2, -34.2, 'Levier Secret', null);

  // Autel de l'Aube (Interaction/Choice quest)
  const altarGroup = new THREE.Group();
  const altarBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.6), matArch);
  altarBase.position.y = 0.55;
  altarGroup.add(altarBase);
  const altarCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa33, emissiveIntensity: 1.0 })
  );
  altarCrystal.position.y = 1.9;
  altarGroup.add(altarCrystal);
  altarGroup.position.set(-10, 0, -27);
  scene.add(altarGroup);
  world.altar = { x: -10, z: -27, mesh: altarGroup, crystal: altarCrystal, used: false, interactRadius: 3.0 };
  world.colliders.push({ minX: -11.2, maxX: -8.8, minZ: -28, maxZ: -26, active: true });

  // =========================================================================
  // 4. ROOM 3: SALLE AU TRÉSOR CACHÉE (x: 14..30, z: -38..-20)
  // =========================================================================
  addFloor(22, -29, 17, 19, matDungeonFloor, 0);
  addWall(30.5, -29, 1.5, 19, 5.8);
  addWall(22, -20, 17, 1.5, 5.8);
  addWall(22, -38, 17, 1.5, 5.8);
  addTorch(22, -23, 2.4, 0xffd166, 12);
  addTorch(22, -35, 2.4, 0xffd166, 12);

  makeChest('chest_secret_1', 26.5, -26, { item: 'w_runic', gold: 40 }, true);
  makeChest('chest_secret_2', 26.5, -32, { item: 'a_obsidian', gold: 100, potions: 2 }, true);
  makeRelic('relic_2', 22, -29);

  // =========================================================================
  // 5. ROOM 4: COULOIR DE COMBAT (x: -9..9, z: -66..-38)
  // =========================================================================
  addFloor(0, -52, 20, 29, matDungeonFloor, 0);
  addWall(-9.5, -52, 1.5, 29, 5.8);
  addWall(9.5, -52, 1.5, 29, 5.8);
  // North wall into Boss Arena (doorway x: -3.5..3.5)
  addWall(-6.8, -66, 6.6, 1.5, 6.2);
  addWall(6.8, -66, 6.6, 1.5, 6.2);

  addPillar(-5.5, -46, 0.7, 5.4);
  addPillar(5.5, -46, 0.7, 5.4);
  addPillar(-5.5, -58, 0.7, 5.4, true);
  addPillar(5.5, -58, 0.7, 5.4, true);
  addTorch(-7.5, -52, 2.5, 0xff7b38, 13);
  addTorch(7.5, -52, 2.5, 0xff7b38, 13);

  makeRelic('relic_3', -6.8, -52);
  makeChest('chest_corridor', 6.8, -62.5, { gold: 70, potions: 2 }, false);

  // Boss Gate (starts open; seals once player enters boss arena!)
  addGate('boss_gate', 0, -66, 7.2, 5.8, 1.0, 0x9b6bff, true);

  // =========================================================================
  // 6. ROOM 5: ARÈNE SCELLÉE DU BOSS (x: -18..18, z: -98..-66)
  // =========================================================================
  addFloor(0, -82, 38, 34, matDungeonFloor, 0);
  addWall(-18.5, -82, 1.6, 34, 7.2);
  addWall(18.5, -82, 1.6, 34, 7.2);
  addWall(0, -98.5, 38, 1.6, 7.2);

  // Boss arena central rune circle
  const sigil = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.1, 32), matBossRune);
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.set(0, 0.04, -82);
  scene.add(sigil);
  const sigilInner = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.2, 6), matBossRune);
  sigilInner.rotation.x = -Math.PI / 2;
  sigilInner.position.set(0, 0.045, -82);
  scene.add(sigilInner);
  world.crystals.push({ mesh: sigilInner, baseY: 0.045, phase: 0, spinOnly: true });

  addPillar(-12, -73, 1.0, 6.8, true);
  addPillar(12, -73, 1.0, 6.8, true);
  addPillar(-12, -91, 1.0, 6.8, true);
  addPillar(12, -91, 1.0, 6.8, true);
  addTorch(-15, -82, 3.0, 0x9b6bff, 18);
  addTorch(15, -82, 3.0, 0x9b6bff, 18);

  // Floating ember / bioluminescent particles
  const pCount = quality === 'high' ? 160 : quality === 'med' ? 95 : 45;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const px = (Math.random() - 0.5) * 44;
    const py = 0.6 + Math.random() * 6.5;
    const pz = 32 - Math.random() * 128;
    pPos[i * 3] = px;
    pPos[i * 3 + 1] = py;
    pPos[i * 3 + 2] = pz;
    world.emberData.push({ speed: 0.35 + Math.random() * 0.55, phase: Math.random() * 6.28, baseY: py });
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0xffb366, size: 0.22, transparent: true, opacity: 0.78 });
  world.embers = new THREE.Points(pGeo, pMat);
  scene.add(world.embers);

  world.update = (dt, time) => {
    // Flickering torches
    for (const t of world.torches) {
      const f = 1 + Math.sin(time * 9 + t.phase) * 0.14 + Math.cos(time * 15 + t.phase) * 0.08;
      if (t.light) t.light.intensity = t.baseIntensity * f;
      t.flame.scale.set(f, f * 1.15, f);
    }
    // Floating crystals
    for (const c of world.crystals) {
      if (c.spinOnly) {
        c.mesh.rotation.z += dt * 0.3;
      } else {
        c.mesh.position.y = c.baseY + Math.sin(time * 2.2 + c.phase) * 0.16;
        c.mesh.rotation.y += dt * 0.9;
      }
    }
    // NPC markers
    for (const n of world.npcs) {
      n.marker.position.y = 2.85 + Math.sin(time * 3.1) * 0.14;
      n.marker.rotation.y += dt * 1.8;
    }
    // Relics
    for (const r of world.relics) {
      if (!r.collected) {
        r.crystal.position.y = 1.25 + Math.sin(time * 3 + r.x) * 0.22;
        r.crystal.rotation.y += dt * 2.1;
      }
    }
    // Altar crystal
    if (world.altar) {
      world.altar.crystal.position.y = 1.9 + Math.sin(time * 2.5) * 0.18;
      world.altar.crystal.rotation.y += dt * 1.2;
    }
    // Animate gates smoothly
    for (const id of Object.keys(world.gates)) {
      const g = world.gates[id];
      g.mesh.position.y += (g.targetY - g.mesh.position.y) * Math.min(1, dt * 4.5);
    }
    // Animate chests
    for (const c of world.chests) {
      if (c.opened && c.lid.rotation.x > -1.35) {
        c.lid.rotation.x = Math.max(-1.35, c.lid.rotation.x - dt * 3.5);
      }
    }
    // Animate levers
    for (const l of world.levers) {
      const target = l.pulled ? 0.52 : -0.45;
      l.handle.rotation.z += (target - l.handle.rotation.z) * Math.min(1, dt * 6);
    }
    // Floating embers
    if (world.embers) {
      const arr = world.embers.geometry.attributes.position.array;
      for (let i = 0; i < world.emberData.length; i++) {
        const d = world.emberData[i];
        arr[i * 3 + 1] += dt * d.speed;
        arr[i * 3] += Math.sin(time + d.phase) * dt * 0.2;
        if (arr[i * 3 + 1] > 7.5) arr[i * 3 + 1] = 0.5;
      }
      world.embers.geometry.attributes.position.needsUpdate = true;
    }
  };

  world.setGateOpen = (id, isOpen) => {
    const g = world.gates[id];
    if (!g) return;
    g.open = isOpen;
    g.col.active = !isOpen;
    g.targetY = isOpen ? g.openY : g.closedY;
  };

  return world;
}

export function resolveCircleCollisions(x, z, radius, colliders) {
  let nx = x, nz = z;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.active) continue;
    const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      const dist = Math.sqrt(d2);
      if (dist > 0.0001) {
        const push = radius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        nx += radius;
      }
    }
  }
  return { x: nx, z: nz };
}
