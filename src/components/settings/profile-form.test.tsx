import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { FAMILY_COPY, SETTINGS_COPY } from "@/lib/copy";
import { updateMyProfile } from "@/lib/family/actions";
import { AVATAR_MAX_BYTES } from "@/lib/family/limits";
import { discardAvatar, uploadAvatarFile } from "@/lib/family/upload-avatar";
import { ProfileForm } from "./profile-form";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/family/actions", () => ({ updateMyProfile: vi.fn() }));
vi.mock("@/lib/family/upload-avatar", () => ({ uploadAvatarFile: vi.fn(), discardAvatar: vi.fn() }));

const FAMILY = "00000000-0000-4000-8000-0000000000f1";
const props = { familyId: FAMILY, name: "Riley", color: "#16a34a", avatarUrl: null };

beforeEach(() => {
  vi.mocked(updateMyProfile).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(uploadAvatarFile).mockReset().mockResolvedValue({ path: `${FAMILY}/new.png` });
  vi.mocked(discardAvatar).mockReset().mockResolvedValue(undefined);
  vi.mocked(toast.success).mockClear();
});

function photo(type = "image/png", size = 10): File {
  const file = new File([new Uint8Array(10)], "photo", { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}
function choose(file: File) {
  fireEvent.change(screen.getByLabelText(FAMILY_COPY.photoLabel), { target: { files: [file] } });
}
function save() {
  fireEvent.click(screen.getByRole("button", { name: SETTINGS_COPY.profileSubmit }));
}

describe("ProfileForm", () => {
  it("shows the current name and a photo input that accepts jpeg, png and webp", () => {
    render(<ProfileForm {...props} />);
    expect(screen.getByLabelText(FAMILY_COPY.displayNameLabel)).toHaveValue("Riley");
    expect(screen.getByLabelText(FAMILY_COPY.photoLabel)).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  });

  it("saves a new name with no upload when no photo is chosen", async () => {
    render(<ProfileForm {...props} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.displayNameLabel), { target: { value: "  Riley R " } });
    save();
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledWith({ name: "Riley R" }));
    expect(uploadAvatarFile).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith(SETTINGS_COPY.profileSavedToast);
  });

  it("refuses a blank name before anything is sent", async () => {
    render(<ProfileForm {...props} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.displayNameLabel), { target: { value: " " } });
    save();
    expect(await screen.findByText(FAMILY_COPY.displayNameRequired)).toBeInTheDocument();
    expect(updateMyProfile).not.toHaveBeenCalled();
    expect(uploadAvatarFile).not.toHaveBeenCalled();
  });

  it("refuses a photo over 1 MiB and uploads nothing", async () => {
    render(<ProfileForm {...props} />);
    choose(photo("image/png", AVATAR_MAX_BYTES + 1));
    save();
    expect(await screen.findByText(FAMILY_COPY.photoTooBig)).toBeInTheDocument();
    expect(uploadAvatarFile).not.toHaveBeenCalled();
    expect(updateMyProfile).not.toHaveBeenCalled();
  });

  it("refuses a photo of the wrong type and uploads nothing", async () => {
    render(<ProfileForm {...props} />);
    choose(photo("image/gif"));
    save();
    expect(await screen.findByText(FAMILY_COPY.photoWrongType)).toBeInTheDocument();
    expect(uploadAvatarFile).not.toHaveBeenCalled();
  });

  it("uploads a valid photo, then saves its path with the name", async () => {
    render(<ProfileForm {...props} />);
    choose(photo());
    save();
    await waitFor(() => expect(updateMyProfile).toHaveBeenCalledWith({ name: "Riley", avatarPath: `${FAMILY}/new.png` }));
    expect(uploadAvatarFile).toHaveBeenCalledWith(FAMILY, expect.any(File));
  });

  it("removes the uploaded photo again when saving fails", async () => {
    vi.mocked(updateMyProfile).mockResolvedValue({ ok: false, formError: FAMILY_COPY.profileSaveFailed });
    render(<ProfileForm {...props} />);
    choose(photo());
    save();
    expect(await screen.findByText(FAMILY_COPY.profileSaveFailed)).toBeInTheDocument();
    expect(discardAvatar).toHaveBeenCalledWith(`${FAMILY}/new.png`);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows the photo error and saves nothing when the upload fails", async () => {
    vi.mocked(uploadAvatarFile).mockResolvedValue({ error: FAMILY_COPY.photoUploadFailed });
    render(<ProfileForm {...props} />);
    choose(photo());
    save();
    expect(await screen.findByText(FAMILY_COPY.photoUploadFailed)).toBeInTheDocument();
    expect(updateMyProfile).not.toHaveBeenCalled();
  });
});
