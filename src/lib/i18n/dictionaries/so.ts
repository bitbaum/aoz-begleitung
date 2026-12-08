import type { Dictionary } from './de'

/**
 * Somali.
 *
 * Not vouched for. Register is informal (`adiga`), following the German source.
 * A reviewer should check `warbixin` for a report — it is closer to "account"
 * or "briefing" than to "I told someone something is broken"; `cabasho`
 * (complaint) is the alternative but carries a grievance connotation the
 * maintenance half of this list does not want.
 */
export const so: Dictionary = {
  'nav.overview': 'Guudmar',
  'nav.apartment': 'Gurigayga',
  'nav.expenses': 'Kharashka la wadaago',
  'nav.roommates': 'Dadka aan wada degganahay',
  'nav.chores': 'Hawlaha guriga',
  'nav.rules': 'Xeerarka guriga',
  'nav.decisions': 'Codbixin',
  'nav.report': 'Wax soo sheeg',
  'nav.reports': 'Warbixinnadayda',
  'nav.messages': 'Farriimaha',
  'nav.housing': 'Guryaha',
  'nav.activities': 'Hawlgallada',
  'nav.marketplace': 'Suuqa',
  'nav.events': 'Dhacdooyinka',
  'nav.preferences': 'Dejinta',
  'nav.accountSecurity': 'Gelitaanka iyo amniga',
  'accountSecurity.deletion':
    'Gelitaankaaga waxaa kuu sameeyay qofka lagula xiriiro. Isaga oo keliya ayaa tirtiri kara.',
  'accountSecurity.help': 'Caawimo iyo xiriir',
  'nav.profile': 'Astaanta',
  'nav.transfer': 'Codso guuritaan',
  'nav.help': 'Caawimo',
  'nav.logout': 'Ka bax',
  'nav.more': 'Wax dheeraad ah',
  'nav.moreTitle': 'Wax walba hal jeeg',
  'nav.closeMore': 'Xir liiska',

  'navGroup.living': 'Guriga',
  'navGroup.community': 'Waqtiga firaaqada & dadka',
  'navGroup.concerns': 'Codsiyadayda',
  'navGroup.integration': 'Shaqo & waxbarasho',
  'navGroup.account': 'Akoonkayga',

  'reports.title': 'Warbixinnadaada',
  'reports.subtitle': 'Wax kasta oo aad soo sheegtay — iyo waxa kooxdu ka tidhi.',
  'reports.showAll': 'Muuji dhammaan warbixinnada',
  'reports.empty': 'Weli waxba ma aadan soo sheegin.',
  'reports.new': 'Warbixin cusub',
  'reports.open': 'Furan',
  'reports.done': 'La xalliyay',
  'reports.pending': 'Kooxdu waxay eegayaan warbixintan.',
  'reports.answer': 'Jawaabta kooxda',
  'reports.viewYours': 'Eeg warbixinnadaada',

  'messages.title': 'Farriimaha',
  'messages.subtitle': 'Qor kooxda taageerada — halkan ayay kaaga jawaabi doonaan.',
  'messages.empty': 'Weli farriimo ma jiraan. Noo qor haddii aad wax u baahan tahay.',
  'messages.placeholder': 'Farriintaada …',
  'messages.send': 'Dir',
  'messages.sending': 'Waa la dirayaa …',
  'messages.sendFailed': 'Farriinta lama diri karin. Fadlan mar kale isku day.',
  'messages.you': 'Adiga',
  'messages.staff': 'Kooxda',
  'messages.unread': 'cusub',

  'action.save': 'Kaydi',
  'action.saving': 'Waa la kaydinayaa ...',
  'action.saved': 'Waa la kaydiyay',
  'action.cancel': 'Jooji',
  'action.back': 'Dib u noqo',
  'action.close': 'Xir',
  'action.showAll': 'Muuji dhammaan',
  'error.generic': 'Waxbaa khaldamay. Fadlan mar kale isku day.',

  'language.label': 'Luqadda',
  'language.change': 'Beddel luqadda',
  'language.machineNotice': 'Tarjumaaddan weli laguma hubin qof afkaas ku hadla.',

  'safety.emergency': 'Xaalad degdeg ah: wac 112 ama la xidhiidh maamulka guriga',
  // One filter bar for every list (components/lists/FilterBar.tsx)
  'listFilter.region': 'Shaandhayaal',
  'listFilter.search': 'Raadi',
  'listFilter.apply': 'Dalbo',
  'listFilter.clearAll': 'Tirtir dhammaan shaandhayaasha',
  'listFilter.remove': 'Ka saar shaandhada',
  'listFilter.more': 'Shaandhayaal kale',
  'listFilter.results': 'Natiijooyin',
  'listFilter.category': 'Qaybta',
  'listFilter.show': 'Muuji',
  // Form checks in the reader's language, not the browser's (components/forms/LocalizedValidity.tsx)
  'validation.required': 'Fadlan buuxi goobtan.',
  'validation.choose': 'Fadlan ka dooro liiska.',
  'validation.check': 'Fadlan calaamadee sanduuqan si aad u sii wadato.',
  'validation.email': 'Fadlan geli ciwaan iimayl sax ah.',
  'validation.format': 'Fadlan hubi waxa aad ku qortay goobtan.',
  'validation.tooShort': 'Fadlan qor ugu yaraan «0» xaraf.',
  'validation.tooLong': 'Fadlan qor ugu badnaan «0» xaraf.',
  'validation.min': 'Qiimuhu waa inuu ahaadaa ugu yaraan «0».',
  'validation.max': 'Qiimuhu waa inuusan ka badnaan «0».',
  // F4 portal
  'nav.complaints': 'Cabasho u dir AOZ',
  'nav.agenda': 'Jadwalka dhacdooyinka',
  'nav.team': 'Dadka aan la xiriiro',
  'navGroup.health': 'Caafimaad & sharci',
  'navGroup.team': 'Kooxdayda',
  'navHint.report': 'Wax baa jabay, ama dhib baa kala dhexeeya qof aad wada deggan tihiin.',
  'navHint.complaints': 'Kuma raacsanid AOZ ama go’aan la gaaray.',
}
