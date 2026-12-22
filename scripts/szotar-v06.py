#!/usr/bin/env python3
# Demó v2.26a – gyűjtő v2.26 6. pont: a Molio_alapszotar_diktalas v0.6 (Google Sheets) TSV-exportjából előállítja az app/utils/dict/baseData06.ts fájlt.
# Futtatás: python3 -I scripts/szotar-v06.py <TSV-mappa> > app/utils/dict/baseData06.ts
# Bemenet: alapszotar_v0.6_Szotar.tsv, alapszotar_v0.6_NEAK_kodlista.tsv, alapszotar_v0.6_Forrasok.tsv (a lapok TSV-exportja).
import csv, json, sys, os
d = sys.argv[1]
rd = lambda n: [r for r in csv.reader(open(os.path.join(d, n), encoding='utf-8'), delimiter='\t')][1:]
S = [r + [''] * (14 - len(r)) for r in rd('alapszotar_v0.6_Szotar.tsv')]
J = lambda x: json.dumps(x, ensure_ascii=False)
print('// Demó v2.26a – gyűjtő v2.26 6. pont: alapszótár v0.6 (Molio_alapszotar_diktalas, Google Sheets, 433 sor) – a „Szótár” lap K–N oszlopa,')
print('// a „NEAK fogászati kódlista” és a „Források” lap. Automatikusan előállítva (scripts/szotar-v06.py) – kézzel ne szerkeszd.')
print('// A kódok 5 karakteres NEAK-alakban (K0210 = K02.1). Az SZ-001–SZ-236 sorok szövege a v0.4 szerint (base.ts); ide csak a kódoszlopaik kerülnek.')
print('/** SZ-001–SZ-236: [NEAK fogászati kód, BNO-kód, forrás, megfeleltetés megjegyzése] */')
print('export const V06_CODES: Record<string, [string, string, string, string]> = {')
for r in S:
    if r[0] <= 'SZ-236' and (r[10] or r[11] or r[12]):
        print(f'  {J(r[0])}: {J([r[10], r[11], r[12], r[13]])},')
print('}')
print('/** SZ-237–SZ-433: [azonosító, kategória, elhangzó formák (;), hivatalos elnevezés, kód, megjegyzés, NEAK-kód, BNO-kód, forrás, megfeleltetés megjegyzése] */')
print('export const V06_NEW: [string, string, string, string, string, string, string, string, string, string][] = [')
for r in S:
    if r[0] >= 'SZ-237':
        print('  ' + J([r[0], r[1], r[2], r[3], r[4], r[5], r[10], r[11], r[12], r[13]]) + ',')
print(']')
print('/** NEAK fogászati kódlista: [kód, megnevezés, fejezet, elszámolási egység, szótársor(ok), forrás] */')
print('export const NEAK_LIST: [string, string, string, string, string, string][] = [')
for r in rd('alapszotar_v0.6_NEAK_kodlista.tsv'):
    r = r + [''] * (6 - len(r)); print('  ' + J(r[:6]) + ',')
print(']')
print('export interface SourceRow { id: string; name: string; publisher: string; url: string; version: string; read: string; legal: string; use: string; rows: string; state: string; note: string }')
print('export const SOURCES: SourceRow[] = [')
K = ['id', 'name', 'publisher', 'url', 'version', 'read', 'legal', 'use', 'rows', 'state', 'note']
for r in rd('alapszotar_v0.6_Forrasok.tsv'):
    r = r + [''] * (11 - len(r)); print('  ' + J(dict(zip(K, r[:11]))) + ',')
print(']')
