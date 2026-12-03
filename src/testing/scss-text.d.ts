/** A style sheet imported as text (`with { loader: 'text' }`): only specs read one. */
declare module '*.scss' {
  const source: string;
  export default source;
}
