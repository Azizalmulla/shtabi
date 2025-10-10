// Component to render text with clickable links
export function TextWithLinks({ text }: { text: string }) {
  // Regular expression to match URLs (including Google Maps URLs with place_id)
  const urlRegex = /(https?:\/\/[^\s]+)/g;

  const parts = text.split(urlRegex);

  return (
    <>
      {parts.map((part, index) => {
        if (urlRegex.test(part)) {
          return (
            <a
              key={index}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              className="textLink"
            >
              {part}
            </a>
          );
        }
        return part;
      })}
    </>
  );
}