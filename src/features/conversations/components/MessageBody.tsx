import { useMemo } from "react";
import { LinkedText } from "@/components/LinkedText";
import { VideoLinkCard } from "@/components/media/VideoLinkCard";
import { videoLinksOf } from "@/lib/links/videoLinks";
import type { ChatEligibleUser } from "../hooks/useChatEligibleUsers";
import { splitMessageBody } from "../utils/mentions";

type Props = {
  body: string;
  members: ChatEligibleUser[];
  currentUserUuid: string | null;
};

/** A chat message's text: @mentions highlighted, links clickable, and YouTube and Loom videos below it. */
export function MessageBody({ body, members, currentUserUuid }: Props) {
  const parts = splitMessageBody(body, members);
  const videos = useMemo(() => videoLinksOf(body), [body]);

  return (
    <>
      {parts.map((part, index) => {
        if (part.type === "text") {
          return <LinkedText key={index} text={part.value} />;
        }

        const isSelf = part.userUuid === currentUserUuid;

        return (
          <span
            key={index}
            className={`font-medium rounded px-1 py-px ${
              isSelf ? "bg-amber-200 text-amber-950" : "bg-blue-50 text-lightBlue"
            }`}
          >
            @{part.name}
          </span>
        );
      })}
      {videos.map((video) => (
        <VideoLinkCard key={video.infoUrl} video={video} />
      ))}
    </>
  );
}
