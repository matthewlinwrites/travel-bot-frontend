import ReactMarkdown, {
  type Components,
  type ExtraProps,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, ElementContent } from "hast";
import {
  isItineraryList,
  parseItineraryItem,
  type ItineraryItem,
} from "../utils/itinerary";
import { ItineraryCard } from "./ItineraryCard";

/**
 * Tailwind-styled element overrides for rendered markdown.
 *
 * Keep all element styling here so it can be extended in one place
 * (e.g. to render itinerary items as cards).
 *
 * Raw HTML in the markdown source is intentionally NOT rendered
 * (no rehype-raw), so model output can't inject markup.
 */
/**
 * Props to forward to the DOM element: drops react-markdown's `node` prop
 * and any incoming `className` so our Tailwind classes always win.
 */
function domProps<P extends ExtraProps & { className?: string }>({
  node,
  className,
  ...rest
}: P) {
  void node;
  void className;
  return rest;
}

/** Plain text of a hast subtree (like hast-util-to-string). */
function textOf(node: ElementContent | Element): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") {
    if (node.tagName === "br") return " ";
    return node.children.map(textOf).join("");
  }
  return "";
}

function isList(node: ElementContent): node is Element {
  return (
    node.type === "element" && (node.tagName === "ul" || node.tagName === "ol")
  );
}

function isListItem(node: ElementContent): node is Element {
  return node.type === "element" && node.tagName === "li";
}

/** Split an `<li>` into its own text and the text of its nested sub-items. */
function splitListItem(li: Element): { text: string; subItems: string[] } {
  const own: string[] = [];
  const subItems: string[] = [];
  for (const child of li.children) {
    if (isList(child)) {
      for (const sub of child.children.filter(isListItem)) {
        subItems.push(textOf(sub).trim());
      }
    } else {
      // Separate block children (e.g. <p> in loose lists) with a space.
      own.push(textOf(child));
    }
  }
  return { text: own.join(" ").replace(/\s+/g, " ").trim(), subItems };
}

/**
 * If most items of a list look like itinerary entries (have a time or a
 * location), return a card model for every item; otherwise null so the list
 * renders as ordinary bullets. Partial (streaming) items that don't qualify
 * yet simply keep the list as bullets until enough of them do.
 */
function itineraryCards(list: Element | undefined): ItineraryItem[] | null {
  if (!list) return null;
  const parts = list.children.filter(isListItem).map(splitListItem);
  const parsed = parts.map((p) => parseItineraryItem(p.text, p.subItems));
  if (!isItineraryList(parsed)) return null;
  return parsed.map(
    (item, i) =>
      item ?? {
        title: parts[i].text,
        details: parts[i].subItems
          .filter(Boolean)
          .map((value) => ({ label: "", value })),
      },
  );
}

function ItineraryList({ items }: { items: ItineraryItem[] }) {
  return (
    <ul className="my-3 list-none space-y-2 p-0 first:mt-0 last:mb-0">
      {items.map((item, i) => (
        <ItineraryCard key={i} item={item} />
      ))}
    </ul>
  );
}

/** A paragraph consisting only of bold text, e.g. `**Dec 27, 2026**`. */
function isBoldHeading(node: Element | undefined): boolean {
  if (!node) return false;
  const kids = node.children.filter(
    (c) => !(c.type === "text" && c.value.trim() === ""),
  );
  return (
    kids.length === 1 &&
    kids[0].type === "element" &&
    kids[0].tagName === "strong" &&
    textOf(kids[0]).trim().length <= 60
  );
}

const components: Components = {
  p: (props) =>
    isBoldHeading(props.node) ? (
      <p
        className="mt-4 mb-2 border-b border-gray-300 pb-1 text-sm text-gray-900 first:mt-0 last:mb-0 dark:border-gray-600 dark:text-gray-100"
        {...domProps(props)}
      />
    ) : (
      <p className="my-2 first:mt-0 last:mb-0" {...domProps(props)} />
    ),
  strong: (props) => <strong className="font-semibold" {...domProps(props)} />,
  em: (props) => <em className="italic" {...domProps(props)} />,
  h1: (props) => (
    <h1
      className="mt-4 mb-2 text-lg font-semibold first:mt-0"
      {...domProps(props)}
    />
  ),
  h2: (props) => (
    <h2
      className="mt-4 mb-2 text-base font-semibold first:mt-0"
      {...domProps(props)}
    />
  ),
  h3: (props) => (
    <h3
      className="mt-3 mb-1 text-sm font-semibold first:mt-0"
      {...domProps(props)}
    />
  ),
  h4: (props) => (
    <h4
      className="mt-3 mb-1 text-sm font-medium text-gray-700 first:mt-0 dark:text-gray-300"
      {...domProps(props)}
    />
  ),
  ul: (props) => {
    const cards = itineraryCards(props.node);
    if (cards) return <ItineraryList items={cards} />;
    return (
      <ul
        className="my-2 list-disc space-y-1 pl-5 first:mt-0 last:mb-0 [&_ul]:my-1 [&_ul]:list-[circle] [&_ol]:my-1"
        {...domProps(props)}
      />
    );
  },
  ol: (props) => {
    const cards = itineraryCards(props.node);
    if (cards) return <ItineraryList items={cards} />;
    return (
      <ol
        className="my-2 list-decimal space-y-1 pl-5 first:mt-0 last:mb-0 [&_ol]:my-1 [&_ul]:my-1"
        {...domProps(props)}
      />
    );
  },
  li: (props) => <li className="pl-1 [&>p]:my-1" {...domProps(props)} />,
  a: (props) => (
    <a
      className="text-blue-600 underline underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
      target="_blank"
      rel="noopener noreferrer"
      {...domProps(props)}
    />
  ),
  code: (props) => {
    // Fenced blocks get a `language-*` class; style those via `pre` instead.
    const { className } = props;
    const isBlock = /language-/.test(className ?? "");
    return (
      <code
        className={
          isBlock
            ? className
            : "rounded bg-gray-200 px-1 py-0.5 font-mono text-[0.85em] dark:bg-gray-700"
        }
        {...domProps(props)}
      />
    );
  },
  pre: (props) => (
    <pre
      className="my-2 overflow-x-auto rounded-md bg-gray-200 p-3 font-mono text-xs dark:bg-gray-900 [&>code]:bg-transparent [&>code]:p-0"
      {...domProps(props)}
    />
  ),
  blockquote: (props) => (
    <blockquote
      className="my-2 border-l-4 border-gray-300 pl-3 text-gray-700 italic dark:border-gray-600 dark:text-gray-300"
      {...domProps(props)}
    />
  ),
  hr: (props) => (
    <hr
      className="my-3 border-gray-300 dark:border-gray-600"
      {...domProps(props)}
    />
  ),
  table: (props) => (
    <div className="my-2 overflow-x-auto">
      <table
        className="w-full border-collapse text-left text-xs"
        {...domProps(props)}
      />
    </div>
  ),
  thead: (props) => (
    <thead className="bg-gray-200 dark:bg-gray-700" {...domProps(props)} />
  ),
  th: (props) => (
    <th
      className="border border-gray-300 px-2 py-1 font-semibold dark:border-gray-600"
      {...domProps(props)}
    />
  ),
  td: (props) => (
    <td
      className="border border-gray-300 px-2 py-1 dark:border-gray-600"
      {...domProps(props)}
    />
  ),
};

const remarkPlugins = [remarkGfm];

export function Markdown({ content }: { content: string }) {
  return (
    <div className="text-sm break-words">
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
