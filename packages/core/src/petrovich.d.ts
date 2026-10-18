declare module 'petrovich' {
  type Gender = 'male' | 'female' | 'androgynous';
  type Case = 'genitive' | 'dative' | 'accusative' | 'instrumental' | 'prepositional';
  type Person = { first?: string; middle?: string; last?: string; gender?: Gender };

  interface Petrovich {
    (person: Person, gcase: Case): Required<Person>;
    detect_gender(middle: string): Gender;
  }

  const petrovich: Petrovich;
  export default petrovich;
}
