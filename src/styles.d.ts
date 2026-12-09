// esbuild inlines these stylesheets as text when it bundles the frame entries.
declare module "*.css" {
  const text: string;
  export default text;
}
