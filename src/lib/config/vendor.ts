/**
 * Who makes this product and runs this installation.
 *
 * Not the organisation whose name is on it (`operators/`), and not the place
 * it works in (`regions/`): the party a visitor can write to about the site
 * itself, named on the legal pages. Whoever runs their own installation
 * changes this file and nothing else.
 */
export const VENDOR = {
  name: 'Cato',
  site: 'orangecat.ch',
  email: 'cato@orangecat.ch',
  sourceRepo: 'https://github.com/bitbaum/aoz-begleitung',
  /**
   * The feedback window on the public pages, a service of the same party.
   * `null` loads no script, and the privacy page then says nothing about one.
   */
  feedback: {
    host: 'loki.orangecat.ch',
    script: 'https://loki.orangecat.ch/widget.js',
    project: 'fcw_757c716fede237047d988f8d715a144d',
  } as { host: string; script: string; project: string } | null,
} as const
