import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { DISPLAY_COPY } from "@/lib/copy";
import { createDisplayLink, revokeDisplayLink } from "@/lib/display/actions";
import type { DisplayLink } from "@/lib/display/queries";
import { WallDisplaySection } from "./wall-display-section";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/display/actions", () => ({ createDisplayLink: vi.fn(), revokeDisplayLink: vi.fn() }));
vi.mock("@/components/events/use-browser-time-zone", () => ({ useBrowserTimeZone: () => "America/Chicago" }));

const ALEX = "00000000-0000-4000-8000-0000000000a1";
const PATH = `/display/${"A".repeat(43)}`;
const URL = `${window.location.origin}${PATH}`;

function link(n: number, over: Partial<DisplayLink> = {}): DisplayLink {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    label: `Link ${n}`,
    createdBy: ALEX,
    createdAt: "2026-12-21T18:00:00Z",
    lastSeenAt: null,
    ...over,
  };
}

const names = { [ALEX]: "Alex" };
const confirmSpy = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  window.confirm = confirmSpy;
  vi.mocked(createDisplayLink).mockResolvedValue({ status: "created", path: PATH });
  vi.mocked(revokeDisplayLink).mockResolvedValue({ ok: true });
});

async function create(label = "Kitchen") {
  fireEvent.change(screen.getByLabelText(DISPLAY_COPY.labelLabel), { target: { value: label } });
  fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.create }));
  return screen.findByRole("dialog", { name: DISPLAY_COPY.createdTitle });
}

describe("WallDisplaySection", () => {
  it("lists each link with its creator, created date and last visit", () => {
    render(
      <WallDisplaySection
        creatorNames={names}
        links={[
          link(1, { label: "Kitchen" }),
          link(2, { label: "Hall", createdBy: null, lastSeenAt: "2026-12-20T14:05:00Z" }),
        ]}
      />,
    );
    const kitchen = screen.getByRole("listitem", { name: "Kitchen" });
    expect(kitchen).toHaveTextContent(DISPLAY_COPY.createdBy("Alex", "Dec 21"));
    expect(kitchen).toHaveTextContent(DISPLAY_COPY.lastSeen(DISPLAY_COPY.never));
    const hall = screen.getByRole("listitem", { name: "Hall" });
    expect(hall).toHaveTextContent(DISPLAY_COPY.createdBy(DISPLAY_COPY.formerMember, "Dec 21"));
    expect(hall).toHaveTextContent(DISPLAY_COPY.lastSeen("Dec 20"));
  });

  it("shows the new link once, with the warning, and forgets it when the dialog closes", async () => {
    render(<WallDisplaySection creatorNames={names} links={[]} />);
    const dialog = await create();
    expect(within(dialog).getByLabelText(DISPLAY_COPY.linkLabel)).toHaveValue(URL);
    expect(dialog).toHaveTextContent(DISPLAY_COPY.linkWarning);
    expect(toast.success).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: DISPLAY_COPY.done }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByDisplayValue(URL)).toBeNull();
    expect(document.body.innerHTML).not.toContain(PATH);
  });

  it("copies the link and says so in words", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<WallDisplaySection creatorNames={names} links={[]} />);
    const dialog = await create();
    fireEvent.click(within(dialog).getByRole("button", { name: DISPLAY_COPY.copyLink }));
    expect(await within(dialog).findByText(DISPLAY_COPY.linkCopied)).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(URL);
  });

  it("checks the label before it calls the server", () => {
    render(<WallDisplaySection creatorNames={names} links={[]} />);
    fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.create }));
    expect(screen.getByText(DISPLAY_COPY.labelRequired)).toBeInTheDocument();
    expect(createDisplayLink).not.toHaveBeenCalled();
  });

  it("shows a refusal from the server", async () => {
    vi.mocked(createDisplayLink).mockResolvedValue({
      status: "error",
      formError: DISPLAY_COPY.errors.display_link_limit,
      label: "Kitchen",
    });
    render(<WallDisplaySection creatorNames={names} links={[]} />);
    fireEvent.change(screen.getByLabelText(DISPLAY_COPY.labelLabel), { target: { value: "Kitchen" } });
    fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.create }));
    expect(await screen.findByRole("alert")).toHaveTextContent(DISPLAY_COPY.errors.display_link_limit);
  });

  it("disables Create, with a hint, at 3 active links", () => {
    render(<WallDisplaySection creatorNames={names} links={[link(1), link(2), link(3)]} />);
    const button = screen.getByRole("button", { name: DISPLAY_COPY.create });
    expect(button).toBeDisabled();
    expect(screen.getByText(DISPLAY_COPY.limitHint)).toBeInTheDocument();
  });

  it("revokes only after an in-app confirm", async () => {
    render(<WallDisplaySection creatorNames={names} links={[link(1, { label: "Kitchen" })]} />);
    const open = () =>
      fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.revokeNamed("Kitchen") }));
    open();
    let dialog = screen.getByRole("dialog", { name: DISPLAY_COPY.revokeTitle("Kitchen") });
    fireEvent.click(within(dialog).getByRole("button", { name: DISPLAY_COPY.cancel }));
    expect(revokeDisplayLink).not.toHaveBeenCalled();

    open();
    dialog = screen.getByRole("dialog", { name: DISPLAY_COPY.revokeTitle("Kitchen") });
    fireEvent.click(within(dialog).getByRole("button", { name: DISPLAY_COPY.revoke }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(DISPLAY_COPY.revokedToast));
    expect(revokeDisplayLink).toHaveBeenCalledWith(link(1).id);
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("keeps the dialog and shows the reason when a revoke fails", async () => {
    vi.mocked(revokeDisplayLink).mockResolvedValue({ ok: false, error: DISPLAY_COPY.genericError });
    render(<WallDisplaySection creatorNames={names} links={[link(1, { label: "Kitchen" })]} />);
    fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.revokeNamed("Kitchen") }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: DISPLAY_COPY.revoke }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(DISPLAY_COPY.genericError);
  });
});
