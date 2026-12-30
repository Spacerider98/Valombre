// Stylized low-poly 3D Player, Enemies (melee, ranged, elite) and 2-Phase Boss

export function createPlayerMesh(scene) {
  const g = new THREE.Group();

  const matArmor = new THREE.MeshStandardMaterial({ color: 0x2a6d7a, roughness: 0.45, metalness: 0.35 });
  const matCloak = new THREE.MeshStandardMaterial({ color: 0x163840, roughness: 0.85, side: THREE.DoubleSide });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xe6c3a5, roughness: 0.65 });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.65 });
  const matBlade = new THREE.MeshStandardMaterial({ color: 0x7afff0, emissive: 0x2ee6d6, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.5 });

  // Legs
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.7, 0.26), matCloak);
  legL.position.set(-0.18, 0.35, 0);
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.18;
  g.add(legR);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.42), matArmor);
  torso.position.y = 1.1;
  g.add(torso);

  // Pauldrons
  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), matGold);
  pauldronL.position.set(-0.44, 1.4, 0);
  g.add(pauldronL);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.44;
  g.add(pauldronR);

  // Cloak cape
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.08), matCloak);
  cape.position.set(0, 1.0, -0.26);
  cape.rotation.x = 0.18;
  g.add(cape);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), matSkin);
  head.position.y = 1.78;
  g.add(head);

  // Hood / crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), matArmor);
  crest.position.y = 1.98;
  g.add(crest);

  // Eyes facing +Z (forward)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2ee6d6 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.05), eyeMat);
  eyeL.position.set(-0.1, 1.8, 0.25);
  g.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  g.add(eyeR);

  // Weapon pivot (right hand)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.46, 1.18, 0.18);
  const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.08), matGold);
  hilt.position.z = 0.2;
  weaponPivot.add(hilt);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 1.45), matBlade);
  blade.position.z = 0.95;
  weaponPivot.add(blade);
  g.add(weaponPivot);

  // Special AoE ring (hidden unless active)
  const aoeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 3.6, 28),
    new THREE.MeshBasicMaterial({ color: 0x2ee6d6, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  aoeRing.rotation.x = -Math.PI / 2;
  aoeRing.position.y = 0.12;
  g.add(aoeRing);

  scene.add(g);
  return { group: g, legL, legR, cape, weaponPivot, blade, matArmor, aoeRing };
}

export function spawnEnemies(scene) {
  const specs = [
    // Hall d'entrée
    { id: 'e_hall_1', type: 'melee', x: 0, z: -8, hp: 58, atk: 9, xp: 32, gold: 18 },
    // Salle des leviers
    { id: 'e_puz_1', type: 'melee', x: -3.5, z: -27, hp: 65, atk: 10, xp: 35, gold: 20 },
    { id: 'e_puz_2', type: 'ranged', x: 4.5, z: -31, hp: 52, atk: 12, xp: 40, gold: 24 },
    // Couloir de combat
    { id: 'e_cor_1', type: 'melee', x: -3.2, z: -45, hp: 72, atk: 12, xp: 38, gold: 22 },
    { id: 'e_cor_2', type: 'ranged', x: 4.0, z: -51, hp: 60, atk: 13, xp: 42, gold: 26 },
    { id: 'e_cor_3', type: 'melee', x: -3.0, z: -56, hp: 75, atk: 12, xp: 40, gold: 22 },
    { id: 'e_cor_elite', type: 'elite', x: 0, z: -61, hp: 145, atk: 18, xp: 75, gold: 50 },
    // Boss
    { id: 'boss_malakor', type: 'boss', name: 'Malakor, Gardien des Braises', x: 0, z: -82, hp: 460, atk: 20, xp: 250, gold: 150 },
  ];

  return specs.map(s => createEnemy(scene, s));
}

function createEnemy(scene, spec) {
  const g = new THREE.Group();
  const isBoss = spec.type === 'boss';
  const isElite = spec.type === 'elite';
  const isRanged = spec.type === 'ranged';
  const scale = isBoss ? 2.25 : isElite ? 1.38 : 1.0;

  const bodyColor = isBoss ? 0x261a2e : isElite ? 0x3b2447 : isRanged ? 0x294452 : 0x452f2f;
  const glowColor = isBoss ? 0xff5e2b : isElite ? 0xc06bff : isRanged ? 0x38d8ff : 0xff7755;

  const matBody = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55, metalness: 0.35 });
  const matGlow = new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 0.9, roughness: 0.2 });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.8 * scale, 1.1 * scale, 0.55 * scale),
    matBody
  );
  body.position.y = 0.85 * scale;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5 * scale, 0.48 * scale, 0.48 * scale), matBody);
  head.position.y = 1.62 * scale;
  g.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.1 * scale, 0.08 * scale), matGlow);
  visor.position.set(0, 1.65 * scale, 0.24 * scale);
  g.add(visor);

  if (isBoss) {
    // Crown horns + floating shoulder shards
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 5), matGlow);
    hornL.position.set(-0.65, 4.35, 0);
    hornL.rotation.z = 0.28;
    g.add(hornL);
    const hornR = hornL.clone();
    hornR.position.x = 0.65;
    hornR.rotation.z = -0.28;
    g.add(hornR);

    const shardL = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), matGlow);
    shardL.position.set(-1.55, 2.9, 0);
    g.add(shardL);
    const shardR = shardL.clone();
    shardR.position.x = 1.55;
    g.add(shardR);
  }

  // Weapon
  const wPivot = new THREE.Group();
  wPivot.position.set(0.55 * scale, 1.1 * scale, 0.18 * scale);
  const weapon = new THREE.Mesh(
    isRanged ? new THREE.OctahedronGeometry(0.26 * scale, 0) : new THREE.BoxGeometry(0.16 * scale, 0.16 * scale, (isBoss ? 1.8 : 1.15) * scale),
    matGlow
  );
  weapon.position.z = isRanged ? 0.5 : 0.65 * scale;
  wPivot.add(weapon);
  g.add(wPivot);

  // Telegraph ring on ground
  const telegraph = new THREE.Mesh(
    new THREE.RingGeometry(0.2, isBoss ? 3.5 : isElite ? 2.2 : 1.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  telegraph.rotation.x = -Math.PI / 2;
  telegraph.position.y = 0.08;
  g.add(telegraph);

  g.position.set(spec.x, 0, spec.z);
  scene.add(g);

  return {
    ...spec,
    maxHp: spec.hp,
    alive: true,
    homeX: spec.x,
    homeZ: spec.z,
    radius: isBoss ? 1.35 : isElite ? 0.85 : 0.65,
    speed: isBoss ? 3.2 : isElite ? 2.9 : isRanged ? 2.4 : 2.75,
    state: 'patrol', // patrol | chase | windup | recover
    timer: Math.random() * 2,
    attackCooldown: 0.9,
    windupDur: isBoss ? 0.85 : isRanged ? 0.85 : 0.62,
    flashTimer: 0,
    phase: 1,
    bossActionIdx: 0,
    vx: 0,
    vz: 0,
    mesh: g,
    matBody,
    matGlow,
    wPivot,
    telegraph,
  };
}
