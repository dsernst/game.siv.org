import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { stats } from '@/lib/game'
import { QuickView } from './QuickView'

test('QuickView separates guess accuracy, group lean and consensus', () => {
  const names = { a: 'A', b: 'B', c: 'C' }
  const result = renderToStaticMarkup(
    <QuickView
      names={names}
      me="a"
      ranked={['c', 'a', 'b']}
      stats={stats([-8, 12, 32], { a: -27, b: -82, c: 21 })}
    />
  )
  expect(result).toContain('C read the room best.')
  expect(result).toContain('Almost spot on.')
  expect(result).toContain('You</strong> expected more disagreement')
  expect(result).toContain('B</strong> was way off.')
  expect(result).toContain('The group slightly agrees with the statement.')
  expect(result).toContain('Opinions were fairly similar.')

  const unanimous = renderToStaticMarkup(
    <QuickView
      names={names}
      me="a"
      ranked={['b', 'a', 'c']}
      stats={stats([-100, -100, -100], { a: 0, b: -60, c: 50 })}
    />
  )
  expect(unanimous).toContain('It’s unanimous.')
  expect(unanimous).toContain('Everyone strongly disagrees with the statement.')

  const tie = renderToStaticMarkup(
    <QuickView
      names={names}
      me="c"
      ranked={['a', 'b']}
      stats={stats([-100, 100], { a: -10, b: 10 })}
    />
  )
  expect(tie).toContain('A and B tied for closest guess.')
  expect(tie).toContain('Opinions were far apart.')
})
