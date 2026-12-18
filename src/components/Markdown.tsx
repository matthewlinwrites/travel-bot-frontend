import ReactMarkdown, {
  type Components,
  type ExtraProps,
} from "react-markdown";
import remarkGfm from "remark-gfm";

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

const components: Components = {
  p: (props) => (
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
  ul: (props) => (
    <ul
      className="my-2 list-disc space-y-1 pl-5 first:mt-0 last:mb-0 [&_ul]:my-1 [&_ul]:list-[circle] [&_ol]:my-1"
      {...domProps(props)}
    />
  ),
  ol: (props) => (
    <ol
      className="my-2 list-decimal space-y-1 pl-5 first:mt-0 last:mb-0 [&_ol]:my-1 [&_ul]:my-1"
      {...domProps(props)}
    />
  ),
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
