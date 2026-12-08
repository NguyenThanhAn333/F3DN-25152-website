import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from './threeSubset';
import { teamMemberImage } from '../../data/content';
import { useAppStore } from '../../store/appStore';
import type { TeamMember } from '../../types';

interface TeamHonorGalleryProps {
  mode?: 'fullscreen' | 'embedded' | 'scroll-pinned';
  scrollProgressRef?: React.MutableRefObject<number>;
  onJumpToMemberIndex?: (idx: number) => void;
  onBack?: () => void;
  onExpandFullscreen?: () => void;
}

export const TeamHonorGallery: React.FC<TeamHonorGalleryProps> = ({
  mode = 'fullscreen',
  scrollProgressRef,
  onJumpToMemberIndex,
  onBack,
  onExpandFullscreen,
}) => {
  const { content, theme, lang } = useAppStore();
  const mountRef = useRef<HTMLDivElement>(null);
  const isEmbedded = mode === 'embedded';
  const isScrollPinned = mode === 'scroll-pinned';

  const members = useMemo(
    () => content.members.filter((m) => m.name.trim() !== '' && m.role.trim() !== ''),
    [content.members]
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [inspecting, setInspecting] = useState<TeamMember | null>(null);
  const [webglError, setWebglError] = useState(false);

  const targetIdxRef = useRef(0);
  const currentAngleRef = useRef(0);
  const autoRotateRef = useRef(true);
  const pausedUntilRef = useRef(0);
  const hoveringRef = useRef(false);
  const inspectingRef = useRef(false);

  useEffect(() => {
    inspectingRef.current = Boolean(inspecting);
  }, [inspecting]);

  const jumpToMember = (nextIdx: number) => {
    const clamped = isScrollPinned
      ? Math.max(0, Math.min(members.length - 1, nextIdx))
      : ((nextIdx % members.length) + members.length) % members.length;
    targetIdxRef.current = clamped;
    autoRotateRef.current = false;
    pausedUntilRef.current = Date.now() + 3800;
    setActiveIdx(clamped);
    if (isScrollPinned && onJumpToMemberIndex) {
      onJumpToMemberIndex(clamped);
    }
  };

  useEffect(() => {
    if ((isEmbedded || isScrollPinned) && !inspecting) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        jumpToMember(targetIdxRef.current + 1);
      } else if (e.key === 'ArrowLeft') {
        jumpToMember(targetIdxRef.current - 1);
      } else if (e.key === 'Escape') {
        if (inspecting) setInspecting(null);
        else onBack?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspecting, isEmbedded, isScrollPinned, members.length, onBack]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || members.length === 0) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      return undefined;
    }

    const isDark = theme === 'dark';
    const bgHex = isDark ? 0x02122f : 0xf0ecdd;
    const accentHex = isDark ? 0x8ba3c5 : 0x23354d;
    const frameHex = isDark ? 0x23354d : 0x495b7d;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || (isEmbedded ? 560 : window.innerHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.042);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);

    // Lighting
    scene.add(new THREE.AmbientLight(0xf0ecdd, isDark ? 0.65 : 1.05));
    scene.add(new THREE.HemisphereLight(0x8ba3c5, bgHex, isDark ? 0.75 : 0.85));
    const keyLight = new THREE.DirectionalLight(0xf0ecdd, 1.15);
    keyLight.position.set(4, 9, 7);
    scene.add(keyLight);

    // Architectural floor & radial grid
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(28, 64),
      new THREE.MeshStandardMaterial({
        color: isDark ? 0x081a38 : 0xe4decb,
        roughness: 0.72,
        metalness: 0.18,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(32, 32, accentHex, frameHex);
    grid.position.y = 0.01;
    (grid.material as THREE.Material).opacity = isDark ? 0.28 : 0.22;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    // Floating frost motes
    const moteCount = 140;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      const r = 4 + Math.random() * 14;
      const a = Math.random() * Math.PI * 2;
      motePos[i * 3] = Math.cos(a) * r;
      motePos[i * 3 + 1] = 0.6 + Math.random() * 5.2;
      motePos[i * 3 + 2] = Math.sin(a) * r;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.Float32BufferAttribute(motePos, 3));
    const motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: accentHex,
        size: 0.06,
        transparent: true,
        opacity: isDark ? 0.6 : 0.45,
      })
    );
    scene.add(motes);

    // Circular 3D gallery ring of all F3DN members
    const carousel = new THREE.Group();
    scene.add(carousel);

    const RADIUS = 8.4;
    const clickableMeshes: Array<{ mesh: THREE.Mesh; memberIndex: number }> = [];
    const createdTextures: THREE.Texture[] = [];

    const makeMemberTexture = (member: TeamMember): THREE.CanvasTexture => {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 640;
      const ctx = canvas.getContext('2d');
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      createdTextures.push(tex);

      const drawCard = (img?: HTMLImageElement) => {
        if (!ctx) return;
        ctx.fillStyle = isDark ? '#0d203e' : '#f8f5ec';
        ctx.fillRect(0, 0, 512, 640);

        ctx.fillStyle = isDark ? '#172b48' : '#e4decb';
        ctx.fillRect(28, 28, 456, 456);
        if (img) {
          const scale = Math.max(456 / img.width, 456 / img.height);
          const sw = 456 / scale;
          const sh = 456 / scale;
          const sx = (img.width - sw) / 2;
          const sy = (img.height - sh) / 2;
          ctx.drawImage(img, sx, sy, sw, sh, 28, 28, 456, 456);
        }

        ctx.strokeStyle = isDark ? 'rgba(139,163,197,0.45)' : 'rgba(35,53,77,0.3)';
        ctx.lineWidth = 3;
        ctx.strokeRect(28, 28, 456, 456);

        const tierLabel = member.id <= 3 ? 'LEADER' : 'MEMBER';
        ctx.fillStyle = isDark ? '#8ba3c5' : '#495b7d';
        ctx.font = '600 18px monospace';
        ctx.fillText(`F3DN #25152 · ${tierLabel} ${String(member.id).padStart(2, '0')}`, 28, 522);

        ctx.fillStyle = isDark ? '#f0ecdd' : '#02122f';
        ctx.font = '700 32px Georgia, serif';
        ctx.fillText(member.name.slice(0, 22), 28, 566);

        ctx.fillStyle = isDark ? '#c2cfe2' : '#23354d';
        ctx.font = '500 22px sans-serif';
        ctx.fillText(member.role.slice(0, 28), 28, 604);

        tex.needsUpdate = true;
      };

      drawCard();
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => drawCard(img);
      img.src = teamMemberImage(member.id);

      return tex;
    };

    const frameGeo = new THREE.BoxGeometry(2.34, 2.9, 0.14);
    const artGeo = new THREE.PlaneGeometry(2.14, 2.68);
    const frameMat = new THREE.MeshStandardMaterial({
      color: frameHex,
      roughness: 0.4,
      metalness: 0.35,
    });

    members.forEach((member, idx) => {
      const angle = (idx / members.length) * Math.PI * 2;
      const group = new THREE.Group();
      group.position.set(Math.sin(angle) * RADIUS, 2.05, Math.cos(angle) * RADIUS);
      group.rotation.y = angle;

      group.add(new THREE.Mesh(frameGeo, frameMat));

      const artTex = makeMemberTexture(member);
      const artMesh = new THREE.Mesh(artGeo, new THREE.MeshBasicMaterial({ map: artTex }));
      artMesh.position.z = 0.08;
      group.add(artMesh);

      clickableMeshes.push({ mesh: artMesh, memberIndex: idx });
      carousel.add(group);
    });

    const coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.62, 0),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        roughness: 0.25,
        metalness: 0.65,
        wireframe: true,
      })
    );
    coreMesh.position.set(0, 2.0, 0);
    scene.add(coreMesh);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = false;
    let dragStartX = 0;
    let movedDist = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      dragStartX = e.clientX;
      movedDist = 0;
      autoRotateRef.current = false;
      pausedUntilRef.current = Date.now() + 3800;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX;
      movedDist += Math.abs(dx);
      if (Math.abs(dx) > 44) {
        dragStartX = e.clientX;
        jumpToMember(dx > 0 ? targetIdxRef.current - 1 : targetIdxRef.current + 1);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (movedDist > 12) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(
        clickableMeshes.map((c) => c.mesh),
        false
      );
      if (hits[0]) {
        const hitItem = clickableMeshes.find((c) => c.mesh === hits[0].object);
        if (hitItem) {
          if (hitItem.memberIndex === targetIdxRef.current) {
            setInspecting(members[hitItem.memberIndex]);
          } else {
            jumpToMember(hitItem.memberIndex);
          }
        }
      }
    };

    let wheelLock = 0;
    const onWheel = (e: WheelEvent) => {
      if (isEmbedded || isScrollPinned) return;
      e.preventDefault();
      const now = Date.now();
      if (now - wheelLock < 200) return;
      wheelLock = now;
      if (e.deltaY > 0 || e.deltaX > 0) {
        jumpToMember(targetIdxRef.current + 1);
      } else {
        jumpToMember(targetIdxRef.current - 1);
      }
    };

    const onPointerEnter = () => {
      hoveringRef.current = true;
    };
    const onPointerLeave = () => {
      hoveringRef.current = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerenter', onPointerEnter);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    if (!isEmbedded && !isScrollPinned) {
      renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    }

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || (isEmbedded ? 560 : window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    camera.position.set(0, 2.15, RADIUS + 4.35);
    camera.lookAt(0, 2.0, RADIUS - 1.5);

    const stepRad = (Math.PI * 2) / members.length;
    const totalScrollAngle = ((members.length - 1) / members.length) * Math.PI * 2;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastTime = performance.now();
    let lastReportedPct = -1;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (isScrollPinned && scrollProgressRef) {
        // Scroll-locked progression across Member 1 -> Member N
        const p = Math.max(0, Math.min(1, scrollProgressRef.current));
        const desired = -p * totalScrollAngle;
        currentAngleRef.current += (desired - currentAngleRef.current) * 0.14;

        const frontIdx = Math.max(
          0,
          Math.min(members.length - 1, Math.round(p * (members.length - 1)))
        );
        if (frontIdx !== targetIdxRef.current) {
          targetIdxRef.current = frontIdx;
          setActiveIdx(frontIdx);
        }
        const pct = Math.round(p * 100);
        if (pct !== lastReportedPct) {
          lastReportedPct = pct;
          setProgressPct(pct);
        }
      } else {
        if (!autoRotateRef.current && Date.now() >= pausedUntilRef.current && !dragging) {
          autoRotateRef.current = true;
        }

        if (autoRotateRef.current && !hoveringRef.current && !inspectingRef.current && !prefersReduced) {
          currentAngleRef.current -= 0.11 * dt;
          const frontIdx =
            ((Math.round(-currentAngleRef.current / stepRad) % members.length) + members.length) %
            members.length;
          if (frontIdx !== targetIdxRef.current) {
            targetIdxRef.current = frontIdx;
            setActiveIdx(frontIdx);
          }
        } else {
          const desired = -(targetIdxRef.current / members.length) * Math.PI * 2;
          let delta = (desired - currentAngleRef.current) % (Math.PI * 2);
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          currentAngleRef.current += delta * 0.085;
        }
      }

      carousel.rotation.y = currentAngleRef.current;

      coreMesh.rotation.y += 0.45 * dt;
      coreMesh.rotation.x += 0.22 * dt;
      motes.rotation.y += 0.06 * dt;

      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerenter', onPointerEnter);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (!isEmbedded && !isScrollPinned) {
        renderer.domElement.removeEventListener('wheel', onWheel);
      }
      window.removeEventListener('resize', onResize);
      createdTextures.forEach((t) => t.dispose());
      frameGeo.dispose();
      artGeo.dispose();
      frameMat.dispose();
      moteGeo.dispose();
      renderer.dispose();
    };
  }, [isEmbedded, isScrollPinned, members, scrollProgressRef, theme]);

  const activeMember = members[activeIdx];
  const isInSection = isEmbedded || isScrollPinned;

  return (
    <div
      className={
        isScrollPinned
          ? 'relative w-full h-full overflow-hidden'
          : isEmbedded
            ? 'relative w-full rounded-3xl overflow-hidden border'
            : 'relative w-full min-h-screen overflow-hidden'
      }
      style={
        isScrollPinned
          ? { background: 'var(--bg)' }
          : isEmbedded
            ? {
                borderColor: 'var(--line-strong)',
                background: 'var(--bg)',
                boxShadow: 'var(--shadow-2)',
              }
            : { paddingTop: 'var(--nav-h)', background: 'var(--bg)' }
      }
    >
      {/* 3D Canvas */}
      {!webglError ? (
        <div
          ref={mountRef}
          className={
            isScrollPinned
              ? 'w-full h-full cursor-grab active:cursor-grabbing'
              : isEmbedded
                ? 'w-full h-[500px] sm:h-[580px] cursor-grab active:cursor-grabbing'
                : 'w-full h-[calc(100vh-var(--nav-h))] cursor-grab active:cursor-grabbing'
          }
        />
      ) : (
        <div className="p-16 text-center space-y-2">
          <h3 className="f3-display text-2xl m-0">3D Honor Gallery</h3>
          <p className="text-sm m-0" style={{ color: 'var(--fg-muted)' }}>
            WebGL is unavailable in this browser.
          </p>
        </div>
      )}

      {/* Top HUD */}
      <div
        className={
          isInSection
            ? 'pointer-events-none absolute top-4 left-4 right-4 z-20'
            : 'pointer-events-none fixed left-0 right-0 z-20 px-4 sm:px-8'
        }
        style={isInSection ? undefined : { top: 'calc(var(--nav-h) + 16px)' }}
      >
        <div className="f3-container grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="hidden sm:block" aria-hidden="true" />
          {isScrollPinned && activeMember ? (
            <div className="pointer-events-auto f3-surface col-span-2 sm:col-span-1 w-full sm:w-[380px] justify-self-start sm:justify-self-center rounded-2xl px-3 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => jumpToMember(targetIdxRef.current - 1)}
                  className="f3-btn f3-btn-line text-xs px-2.5 py-1"
                  aria-label="Previous member"
                >
                  ←
                </button>

                <button
                  type="button"
                  onClick={() => setInspecting(activeMember)}
                  className="flex-1 min-w-0 border-0 bg-transparent text-center cursor-pointer px-1.5"
                  style={{ color: 'var(--fg)' }}
                >
                  <div className="text-sm font-bold truncate">{activeMember.name}</div>
                  <div className="font-mono text-[11px] truncate" style={{ color: 'var(--fg-faint)' }}>
                    {activeMember.role} · {String(activeIdx + 1).padStart(2, '0')}/{String(members.length).padStart(2, '0')}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => jumpToMember(targetIdxRef.current + 1)}
                  className="f3-btn f3-btn-line text-xs px-2.5 py-1"
                  aria-label="Next member"
                >
                  →
                </button>
              </div>
              <div
                className="h-1 w-full rounded-full overflow-hidden"
                style={{ background: 'var(--line)' }}
                aria-label="Team gallery scroll progress"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
                />
              </div>
            </div>
          ) : (
            <div className="pointer-events-auto f3-surface col-span-2 sm:col-span-1 justify-self-start sm:justify-self-center rounded-full px-3.5 py-1.5 flex items-center gap-2.5">
              <span className="font-mono text-xs" style={{ color: 'var(--accent)' }}>
                3D TEAM STAGE
              </span>
              <span className="text-xs hidden sm:inline" style={{ color: 'var(--fg-muted)' }}>
                {lang === 'Vietnamese'
                  ? 'Kéo ngang hoặc bấm vào khung ảnh 3D'
                  : 'Drag horizontally or click any 3D frame'}
              </span>
            </div>
          )}

          <div className="justify-self-end">
            {isInSection && onExpandFullscreen ? (
              <button
                type="button"
                onClick={onExpandFullscreen}
                className="pointer-events-auto f3-btn f3-btn-line text-xs px-3.5 py-1.5 shrink-0"
              >
                {lang === 'Vietnamese' ? 'Toàn màn hình ↗' : 'Fullscreen ↗'}
              </button>
            ) : onBack ? (
              <button type="button" onClick={onBack} className="pointer-events-auto f3-btn f3-btn-line text-xs shrink-0">
                ← {content.nav.about}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Bottom Carousel Controls (Fullscreen / standalone mode only — avoids colliding with bottom nav bar) */}
      {activeMember && !isScrollPinned && (
        <div
          className={
            isInSection
              ? 'pointer-events-none absolute bottom-5 left-4 right-4 z-20'
              : 'pointer-events-none fixed bottom-6 left-0 right-0 z-20 px-4'
          }
        >
          <div className="pointer-events-auto f3-surface max-w-lg mx-auto rounded-3xl px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => jumpToMember(targetIdxRef.current - 1)}
                className="f3-btn f3-btn-line text-xs px-3 py-1.5"
                aria-label="Previous member"
              >
                ←
              </button>

              <button
                type="button"
                onClick={() => setInspecting(activeMember)}
                className="flex-1 min-w-0 border-0 bg-transparent text-center cursor-pointer px-2"
                style={{ color: 'var(--fg)' }}
              >
                <div className="text-sm font-bold truncate">{activeMember.name}</div>
                <div className="font-mono text-[11px] truncate" style={{ color: 'var(--fg-faint)' }}>
                  {activeMember.role} · {activeIdx + 1}/{members.length}
                </div>
              </button>

              <button
                type="button"
                onClick={() => jumpToMember(targetIdxRef.current + 1)}
                className="f3-btn f3-btn-line text-xs px-3 py-1.5"
                aria-label="Next member"
              >
                →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Dossier Modal */}
      {inspecting && (
        <div
          onClick={() => setInspecting(null)}
          className="fixed inset-0 z-[85] grid place-items-center p-4"
          style={{ background: 'rgba(2, 18, 47, 0.72)', backdropFilter: 'blur(12px)' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="f3-surface rounded-3xl p-6 max-w-sm w-full text-center space-y-4"
          >
            <div
              className="w-56 h-56 mx-auto rounded-2xl overflow-hidden border"
              style={{ borderColor: 'var(--line-strong)' }}
            >
              <img
                src={teamMemberImage(inspecting.id)}
                alt={inspecting.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="font-mono text-xs m-0" style={{ color: 'var(--accent)' }}>
                F3DN #25152 · #{String(inspecting.id).padStart(2, '0')}
              </p>
              <h3 className="f3-display text-3xl mt-1 mb-0">{inspecting.name}</h3>
              <p className="text-sm mt-1 mb-0" style={{ color: 'var(--fg-muted)' }}>
                {inspecting.role}
              </p>
            </div>
            <button type="button" onClick={() => setInspecting(null)} className="f3-btn f3-btn-primary">
              {content.ui.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
