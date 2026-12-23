import { connection } from 'next/server'
import { Suspense } from 'react'
import { Room } from './Room'

// Per-room opengraph-image reads params, so Next needs the route marked dynamic
async function DynamicMarker() {
  await connection()
  return null
}

export default function Page() {
  return (
    <>
      <Suspense>
        <Room />
      </Suspense>
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
    </>
  )
}
