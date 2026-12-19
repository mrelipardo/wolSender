declare module "*.svg" {
  const content: string;
  export default content;
}

declare module "*.png" {
  const content: string;
  export default content;
}

declare module "*.jpg" {
  const content: string;
  export default content;
}

// Extend Decky UI text field props to allow placeholder hints
declare module "@decky/ui" {
  interface TextFieldProps {
    placeholder?: string;
  }
}
