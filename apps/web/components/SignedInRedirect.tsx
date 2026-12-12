// inline script, not an effect: the token is in localStorage and an effect would flash
export function SignedInRedirect({ path, to = "/dashboard" }: { path: string; to?: string }) {
  const js = `try{if(location.pathname===${JSON.stringify(path)}&&localStorage.getItem("token"))location.replace(${JSON.stringify(to)})}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
