// splits a heading into words so each can animate in (see globals.css)
export default function Words({ text, onLoad = false }: { text: string; onLoad?: boolean }) {
  return (
    <span className={onLoad ? "sb-words-load" : "sb-words"}>
      {text.split(" ").map((w, i) => (
        <span key={i} style={{ "--w": i } as React.CSSProperties}>
          {w}{" "}
        </span>
      ))}
    </span>
  );
}
