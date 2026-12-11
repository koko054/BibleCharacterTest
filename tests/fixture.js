// 테스트 전용: 유효한 최소 콘텐츠 CSV 묶음
const TYPES = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];

const csv = rows => rows.map(r => r.map(v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(',')).join('\n') + '\n';

export function validTexts() {
  return {
    questions: '# 주석\n' + csv([
      ['emoji', 'question', 'c1_text', 'c1_letter', 'c1_weight', 'c2_text', 'c2_letter', 'c2_weight',
        'c3_text', 'c3_letter', 'c3_weight', 'c4_text', 'c4_letter', 'c4_weight'],
      ['👋', 'q1', 'a', 'E', '2', 'b', 'E', '', 'c', 'I', '1', 'd', 'I', '2'],
      ['📖', 'q2', 'a', 'N', '1', 'b', 'S', '1', '', '', '', '', '', ''],
      ['😮', 'q3', 'a', 'T', '1.5', 'b', 'F', '1.5', '', '', '', '', '', ''],
      ['🎒', 'q4', 'a', 'P', '', 'b', 'J', '', 'c', 'J', '0.5', '', '', '']
    ]),
    characters: csv([
      ['type', 'animal', 'emoji', 'title', 'color', 'summary', 'shine1', 'shine2', 'shine3', 'role1', 'role2', 'role3',
        'prayer', 'ask1', 'ask2', 'person', 'person_why', 'reading', 'verse_ref', 'verse_gist'],
      ...TYPES.map(t => [t, '동물' + t, '🐾', '제목', '#FFFFFF', '요약', 's1', 's2', 's3', 'r1', 'r2', '',
        '기도', 'q1', 'q2', '인물' + t, '이유', '창세기 1장', '창세기 1:1', '요약 구절'])
    ]),
    temperaments: csv([
      ['code', 'name', 'emoji', 'color', 'missing'],
      ['NF', '공감러', '💛', '#FFD86B', 'm'], ['NT', '전략가', '💙', '#8EC5FF', 'm'],
      ['SJ', '살림꾼', '💚', '#86DDA8', 'm'], ['SP', '행동파', '🧡', '#FFB07A', 'm']
    ]),
    temp_pairs: csv([
      ['pair', 'nick', 'text', 'activity', 'caution', 'question'],
      ...['NF-NF', 'NF-NT', 'NF-SJ', 'NF-SP', 'NT-NT', 'NT-SJ', 'NT-SP', 'SJ-SJ', 'SJ-SP', 'SP-SP']
        .map(p => [p, 'n', 't', 'a', 'c', 'q'])
    ]),
    team_types: csv([
      ['code', 'name', 'emoji', 'tag', 'text', 'activity'],
      ...['ARK', 'BALANCE', 'NF', 'NT', 'SJ', 'SP'].map(c => [c, 'n', 'e', 't', 'x', 'a'])
    ]),
    axis_comments: csv([
      ['letter', 'comment'],
      ...'EISNTFJP'.split('').map(l => [l, 'c' + l])
    ]),
    settings: csv([
      ['key', 'value', '설명'],
      ['sn_same', '10', 'S/N 같을 때']
    ]),
    ground_rules: '# 주석\n' + csv([
      ['key', 'emoji', 'title', 'placeholder', 'chips'],
      ['intro', '', '소개 제목', '소개', ''],
      ...['goal', 'meet', 'roles', 'secret', 'prayer', 'disagree', 'hurt', 'absent', 'own']
        .map((k, i) => [k, '✨', 't' + k, 'p' + k, i === 0 ? 'c1| c2 ||' : ''])
    ])
  };
}

// 특정 파일의 n번째 데이터 행(0부터)의 칸 하나를 바꾼다
export function withCell(texts, file, rowIndex, col, value) {
  const lines = texts[file].split('\n');
  const headerAt = lines.findIndex(l => l && !l.startsWith('#'));
  const header = lines[headerAt].split(',');
  const target = headerAt + 1 + rowIndex;
  const cells = lines[target].split(',');
  cells[header.indexOf(col)] = value;
  lines[target] = cells.join(',');
  return { ...texts, [file]: lines.join('\n') };
}
