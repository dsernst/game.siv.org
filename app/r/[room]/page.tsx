import { Suspense } from 'react'
import { Room } from './Room'

export default function Page() {
  return (
    <Suspense>
      <Room />
    </Suspense>
  )
}
