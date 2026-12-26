import { useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { BufferAttribute, BufferGeometry } from 'three';
import { useObjStore } from './objStore';

function CameraTracker() {
  const camera = useThree((s) => s.camera);
  const set = useObjStore((s) => s.set);
  useEffect(() => {
    set({ camera, cameraVersion: useObjStore.getState().cameraVersion + 1 });
  }, [camera, set]);
  return null;
}

function Model() {
  const mesh = useObjStore((s) => s.mesh);
  const rotation = useObjStore((s) => s.rotation);
  const geometry = useMemo(() => {
    if (!mesh) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(mesh.positions, 3));
    g.setIndex(new BufferAttribute(mesh.indices, 1));
    g.computeVertexNormals();
    return g;
  }, [mesh]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} rotation={[(rotation[0] * Math.PI) / 2, (rotation[1] * Math.PI) / 2, (rotation[2] * Math.PI) / 2]}>
      <meshStandardMaterial color="#d8d6e6" roughness={0.6} metalness={0.05} side={2} />
    </mesh>
  );
}

/** Orbit view of the imported mesh. Baking uses this camera's orientation. */
export function ObjViewport() {
  const kind = useObjStore((s) => s.cameraKind);
  const set = useObjStore((s) => s.set);
  const hasMesh = useObjStore((s) => s.mesh !== null);

  return (
    <div className="relative min-w-0 flex-1 overflow-hidden rounded-sm border border-line bg-panel">
      <Canvas frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: false }}>
        {kind === 'perspective' ? (
          <PerspectiveCamera makeDefault position={[0, 0.6, 2.4]} fov={40} near={0.1} far={50} />
        ) : (
          <OrthographicCamera makeDefault position={[0, 0.6, 3]} zoom={360} near={0.1} far={50} />
        )}
        <CameraTracker />
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 5, 4]} intensity={1.6} />
        <directionalLight position={[-4, -2, -3]} intensity={0.4} />
        <Model />
        <gridHelper args={[3, 12, '#555a7a', '#33364a']} position={[0, -0.55, 0]} />
        <OrbitControls
          makeDefault
          enableDamping={false}
          onEnd={() => set({ cameraVersion: useObjStore.getState().cameraVersion + 1 })}
        />
      </Canvas>
      {!hasMesh && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">
          Open a .obj file to see it here
        </div>
      )}
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-panel/80 px-2 py-0.5 text-[11px] text-muted backdrop-blur">
        Drag to orbit, wheel to zoom, right-drag to pan. The bake follows this view.
      </div>
    </div>
  );
}
