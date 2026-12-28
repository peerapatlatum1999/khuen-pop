'use strict'

// Both pages use the same map, scene loader, collision rules, audio, and match loop.
// Only the owner page receives authoring tools. Reject an incomplete build.
function playerSource(source) {
  let depth = 0
  let kept = ''
  let at = 0
  const tokens = /\/\*@owner\*\/|\/\*@end-owner\*\/|\/\*@player\s+([\s\S]*?)\*\//g
  for (const m of source.matchAll(tokens)) {
    if (!depth) kept += source.slice(at, m.index)
    if (m[1] !== undefined) {
      if (depth) throw Error('Player block inside an owner block')
      kept += m[1]
    } else {
      const opening = m[0] === '/*@owner*/'
      if (opening === !!depth) throw Error('Unbalanced owner markers')
      depth = opening ? 1 : 0
    }
    at = m.index + m[0].length
  }
  if (depth) throw Error('Unclosed owner block')
  kept += source.slice(at)
  kept = kept.replace('<div id="stage"', '<div data-version="play" id="stage"')
             .replaceAll(',#menu #gmstart,', ',')
  if (!kept.includes('data-version="play"') ||
      /@owner|@end-owner|@player|__gmquit|__hudEdit|__edclose|devpw|devbtn|devbox|ED\.open\b|nee-(?:dev|resume|edpw|layout-1)|gmstart|id='gmp'|\/(?:asset|layout)['"]/.test(kept)) {
    throw Error('Player build still references an authoring entry point')
  }
  return kept.replaceAll('<script src="a-', '<script src="/a-')
}
module.exports = {playerSource}
