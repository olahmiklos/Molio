// @ts-nocheck – Node-szkript: a generált mondatkészlet CSV-exportja (npm run mondatkeszlet)
import { writeFileSync } from 'node:fs'
import { sentenceCsv } from './merce/uj-vizsga'
writeFileSync('docs/Molio_diktalasi_mondatkeszlet.csv', sentenceCsv())
