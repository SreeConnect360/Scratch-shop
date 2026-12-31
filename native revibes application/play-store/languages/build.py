"""Turns source/*.txt into the files for Play Console, and refuses to when a language is incomplete or too long.

    python build.py

Source format, one line each: @@ code, T app name, S short description, P paragraph, # heading, - bullet of the
description, N first line and n bullet of the release notes.
"""
import csv
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).parent
SHAPE = 'P#----#--#-----#-----#---#P#P'
KEPT = ['ReeVibes', 'UPI', 'Razorpay', 'Google', 'reevibes.com', 'https://reevibes.com/contact', '"T-shirts under 1000"', '"Use my location"', 'Contact', '7']
LIMITS = {'name': 30, 'short': 80, 'full': 4000, 'notes': 500}
NAMES = dict(line.split('\t') for line in (HERE / 'source' / 'languages.tsv').read_text('utf-8').splitlines() if line)
# These share one text. The English ones only differ in spelling and in the word for a postal code.
SAME = {'es-US': 'es-419', 'fa-AE': 'fa', 'fa-AF': 'fa', 'fa-IR': 'fa', 'ms': 'ms-MY', **{f'en-{c}': 'en-IN' for c in ('AU', 'CA', 'GB', 'SG', 'US', 'ZA')}}
AMERICAN = {'colour': 'color', 'centimetres': 'centimeters'}


def read() -> dict:
    found = {}
    for file in sorted((HERE / 'source').glob('*.txt')):
        for block in file.read_text('utf-8').split('@@ ')[1:]:
            code, *lines = [line.rstrip() for line in block.splitlines() if line.strip()]
            assert code not in found, f'{code} twice'
            found[code] = [(line[0], line[2:].strip()) for line in lines]
    return found


def compose(code: str, lines: list) -> dict:
    body = [(kind, text) for kind, text in lines if kind in 'P#-']
    assert ''.join(kind for kind, _ in body) == SHAPE, f'{code}: a line is missing: {"".join(k for k, _ in body)}'
    notes = [(kind, text) for kind, text in lines if kind in 'Nn']
    assert ''.join(kind for kind, _ in notes) == 'Nnnnn', f'{code}: release notes'
    full = ''
    for kind, text in body:
        full += {'P': '', '#': '\n\n', '-': '\n• '}[kind] + ('\n' if kind == 'P' and full else '') + text
    one = {k: text for k, text in lines if k in 'TS'}
    text = {'name': one['T'], 'short': one['S'], 'full': full, 'notes': notes[0][1] + ''.join(f'\n• {t}' for _, t in notes[1:])}
    for field, limit in LIMITS.items():
        assert 0 < len(text[field]) <= limit, f'{code}: {field} has {len(text[field])} of {limit}'
    for word in KEPT:
        assert word in full or (word == '7' and re.search('[7७৭۷]', full)), f'{code}: "{word}" is missing'
    assert 'ReeVibes' in text['name'] and 'ReeVibes' in text['notes'], code
    return text


def main() -> None:
    source, result, problems = read(), {}, []
    for code in NAMES:
        origin = SAME.get(code, code)
        if origin not in source:
            problems.append(f'{code}: no text yet')
            continue
        try:
            text = compose(code, source[origin])
        except AssertionError as error:
            problems.append(str(error))
            continue
        if code == 'en-US':
            text = {field: re.sub('|'.join(AMERICAN), lambda m: AMERICAN[m[0]], value) for field, value in text.items()}
        result[code] = text
    problems += [f'{code}: not on the list' for code in source if code not in NAMES]
    print(f'{len(result)} of {len(NAMES)} languages are ready')
    if problems:
        print('\n'.join(problems))
        sys.exit(1)
    with open(HERE / 'store-listing-all-languages.csv', 'w', encoding='utf-8-sig', newline='') as file:
        table = csv.writer(file)
        table.writerow(['Language code', 'Language', 'App name', 'Short description', 'Full description'])
        table.writerows([code, NAMES[code], t['name'], t['short'], t['full']] for code, t in result.items())
    (HERE / 'release-notes-all-languages.txt').write_text('\n'.join(f'<{code}>\n{t["notes"]}\n</{code}>' for code, t in result.items()) + '\n', 'utf-8')
    data = json.dumps([{'code': code, 'language': NAMES[code], **t} for code, t in result.items()], ensure_ascii=False).replace('</', '<\\/')
    page = (HERE / 'source' / 'copy-page.html').read_text('utf-8')
    (HERE / 'copy-one-by-one.html').write_text(page.replace('/*TEXTS*/[]', data), 'utf-8')
    print('longest:', {field: max((len(t[field]), code) for code, t in result.items()) for field in LIMITS})


if __name__ == '__main__':
    main()
