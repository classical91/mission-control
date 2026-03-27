import crypto from 'node:crypto'

export const THEME_BOOTSTRAP_SCRIPT =
  "(function(){try{var t=localStorage.getItem('theme')||'void';var light=['light','paper'];if(light.indexOf(t)===-1)document.documentElement.classList.add('dark')}catch(e){}})()"

export const THEME_BOOTSTRAP_SCRIPT_HASH = `sha256-${crypto
  .createHash('sha256')
  .update(THEME_BOOTSTRAP_SCRIPT)
  .digest('base64')}`
