/** Mobile keyboards love adding a trailing/double space — normalize before
 *  validating or sending, so "Bandit FC " is the same team as "Bandit FC". */
export const normalizeTeamName=(raw:string)=>raw.replace(/\s+/g,' ').trim()
export const isValidTeamName=(name:string)=>/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(name)&&name.length>=3&&name.length<=20
