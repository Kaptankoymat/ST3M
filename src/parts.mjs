// Small ready-made objects. The origin is the attachment point (the ring if hanging, the feet for a person). Sizes are in the order of metres; adjust with "scale".
export default {
  crate: [{ tube: [[0, 0], [0, -.15]], r: .012, c: 'steel' }, { box: [0, -.4], size: [.6, .5, .5], c: 'wood' }, { box: [0, -.4, .26], size: [.62, .07, .02], c: 'orange' }],
  motor: [{ tube: [[0, 0], [0, -.2]], r: .012, c: 'steel' }, { box: [0, -.42], size: [.5, .32, .34], c: 'navy' }, { box: [0, -.23], size: [.3, .08, .24], c: 'steel' }, { cyl: [[.25, -.42], [.36, -.42]], r: .1, c: 'light' }],
  bucket: [{ tube: [[-.16, -.3], [0, 0], [.16, -.3]], r: .01, c: 'steel' }, { cyl: [[0, -.3], [0, -.62]], r: .17, c: 'blue' }],
  lamp: [{ tube: [[0, 0], [0, -.2]], r: .01, c: 'steel' }, { cone: [[0, -.38], [0, -.18]], r: .17, c: 'orange' }, { ball: [0, -.39], r: .055, c: '#ffe9a8' }],
  person: [{ tube: [[0, .06], [0, .75]], r: .08, c: 'navy' }, { tube: [[0, .75], [0, 1.25]], r: .11, c: 'orange' }, { ball: [0, 1.5], r: .13, c: '#e8b98f' }],
}
