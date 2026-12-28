/** Turbopack loader: a staff source file in `options.language`. @see texts.cjs */
const { isStaffSource, translate } = require('./texts.cjs')

module.exports = function staffLanguageLoader(source) {
  const { catalogue } = this.getOptions()
  this.addDependency(catalogue)
  return isStaffSource(this.resourcePath)
    ? translate(source, this.resourcePath, require(catalogue))
    : source
}
