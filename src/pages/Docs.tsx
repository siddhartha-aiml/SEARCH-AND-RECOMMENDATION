import { useState, type ReactNode } from "react";
import recommendation from "../../docs/RECOMMENDATION.md?raw";
import experiments from "../../docs/EXPERIMENTS.md?raw";

const ARTICLES = [
  { id: "recommendation", title: "Recommendation methods", body: recommendation },
  { id: "experiments", title: "How to read an experiment", body: experiments },
] as const;

export function Docs() {
  const [active, setActive] = useState<(typeof ARTICLES)[number]["id"]>("recommendation");
  const article = ARTICLES.find((item) => item.id === active) ?? ARTICLES[0];
  return (
    <main className="page docs">
      <header className="page-intro">
        <p className="eyebrow">Lab notes</p>
        <h1>What this system actually ranks with</h1>
        <div className="doc-tabs">
          {ARTICLES.map((item) => (
            <button key={item.id} type="button" className={item.id === active ? "on" : ""} onClick={() => setActive(item.id)}>
              {item.title}
            </button>
          ))}
        </div>
      </header>
      <article className="markdown">{renderMarkdown(article.body)}</article>
    </main>
  );
}

function renderMarkdown(source: string) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }
    if (line.startsWith("```")) {
      const buffer: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        buffer.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(<pre key={key++}><code>{buffer.join("\n")}</code></pre>);
      continue;
    }
    if (line.startsWith("# ")) {
      blocks.push(<h1 key={key++}>{inline(line.slice(2))}</h1>);
      index += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(<h2 key={key++}>{inline(line.slice(3))}</h2>);
      index += 1;
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(<h3 key={key++}>{inline(line.slice(4))}</h3>);
      index += 1;
      continue;
    }
    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (index < lines.length && lines[index].startsWith("- ")) {
        items.push(lines[index].slice(2));
        index += 1;
      }
      blocks.push(
        <ul key={key++}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{inline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() && !lines[index].startsWith("#") && !lines[index].startsWith("- ") && !lines[index].startsWith("```")) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(<p key={key++}>{inline(paragraph.join(" "))}</p>);
  }
  return blocks;
}

function inline(text: string): ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("`")) nodes.push(<code key={key++}>{token.slice(1, -1)}</code>);
    else if (token.startsWith("**")) nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    else {
      const linked = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linked) {
        nodes.push(
          <a key={key++} href={linked[2]} target="_blank" rel="noreferrer">
            {linked[1]}
          </a>,
        );
      }
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
