import { useEffect } from "react";

export interface IPageTitleProps {
  title: string;
}

export default function PageHeadTitle({ title }: IPageTitleProps) {
  useEffect(() => {
    const prevTitle = document.title;
    if (title) {
      document.title = title + " | SIGMED";
    } else {
      document.title = "SIGMED";
    }
    return () => {
      document.title = prevTitle;
    };
  }, [title]);

  return <></>;
}
