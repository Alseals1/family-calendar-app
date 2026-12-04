import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createChild, updateChild } from "@/lib/family/actions";
import { AVATAR_MAX_BYTES } from "@/lib/family/limits";
import { COLOR_NAMES, FAMILY_COPY } from "@/lib/copy";
import { ChildForm } from "./child-form";

const upload = vi.fn();
const remove = vi.fn();

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ storage: { from: () => ({ upload, remove }) } }),
}));
vi.mock("@/lib/family/actions", () => ({
  createChild: vi.fn(),
  updateChild: vi.fn(),
}));

const FAMILY = "00000000-0000-4000-8000-0000000000f1";
const CHILD_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  upload.mockReset().mockResolvedValue({ data: {}, error: null });
  remove.mockReset().mockResolvedValue({ data: [], error: null });
  vi.mocked(createChild).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(updateChild).mockReset().mockResolvedValue({ ok: true });
});

function photo(type = "image/png", size = 10): File {
  const file = new File([new Uint8Array(10)], "photo", { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function choosePhoto(file: File) {
  fireEvent.change(screen.getByLabelText(FAMILY_COPY.photoLabel), { target: { files: [file] } });
}

function submit(label: string = FAMILY_COPY.addChildSubmit) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

describe("ChildForm (add)", () => {
  it("has a name field, a color group and a photo input that accepts jpeg, png and webp", () => {
    render(<ChildForm familyId={FAMILY} />);
    expect(screen.getByLabelText(FAMILY_COPY.childNameLabel)).toHaveValue("");
    expect(screen.getByRole("radiogroup", { name: FAMILY_COPY.childColorLabel })).toBeInTheDocument();
    expect(screen.getByLabelText(FAMILY_COPY.photoLabel)).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp",
    );
  });

  it("shows a name error and sends nothing when the name is blank", async () => {
    render(<ChildForm familyId={FAMILY} />);
    submit();
    expect(await screen.findByText(FAMILY_COPY.childNameRequired)).toBeInTheDocument();
    expect(createChild).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("creates a child with the name and the chosen color, and no photo", async () => {
    const onDone = vi.fn();
    render(<ChildForm familyId={FAMILY} onDone={onDone} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "  Mia " } });
    fireEvent.click(screen.getByRole("radio", { name: COLOR_NAMES.green }));
    submit();
    await waitFor(() => expect(createChild).toHaveBeenCalledTimes(1));
    expect(createChild).toHaveBeenCalledWith({ name: "Mia", color: "#16a34a" });
    expect(upload).not.toHaveBeenCalled();
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("refuses a photo over 1 MiB before any upload", async () => {
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    choosePhoto(photo("image/png", AVATAR_MAX_BYTES + 1));
    submit();
    expect(await screen.findByText(FAMILY_COPY.photoTooBig)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(createChild).not.toHaveBeenCalled();
  });

  it("refuses a photo that is not jpeg, png or webp before any upload", async () => {
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    choosePhoto(photo("image/gif"));
    submit();
    expect(await screen.findByText(FAMILY_COPY.photoWrongType)).toBeInTheDocument();
    expect(upload).not.toHaveBeenCalled();
    expect(createChild).not.toHaveBeenCalled();
  });

  it("uploads the photo under the family folder, then saves its path", async () => {
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    const file = photo("image/png");
    choosePhoto(file);
    submit();
    await waitFor(() => expect(createChild).toHaveBeenCalledTimes(1));
    const [path, uploaded, options] = upload.mock.calls[0];
    expect(path).toMatch(new RegExp(`^${FAMILY}/[0-9a-f-]{36}\\.png$`));
    expect(uploaded).toBe(file);
    expect(options).toMatchObject({ contentType: "image/png" });
    expect(createChild).toHaveBeenCalledWith({ name: "Mia", color: "#2563eb", avatarPath: path });
  });

  it("does not save the child when the upload fails", async () => {
    upload.mockResolvedValue({ data: null, error: { message: "nope" } });
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    choosePhoto(photo());
    submit();
    expect(await screen.findByText(FAMILY_COPY.photoUploadFailed)).toBeInTheDocument();
    expect(createChild).not.toHaveBeenCalled();
  });

  it("removes the uploaded photo again when saving the child fails", async () => {
    vi.mocked(createChild).mockResolvedValue({ ok: false, formError: FAMILY_COPY.childSaveFailed });
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    choosePhoto(photo());
    submit();
    expect(await screen.findByText(FAMILY_COPY.childSaveFailed)).toBeInTheDocument();
    const [path] = upload.mock.calls[0];
    expect(remove).toHaveBeenCalledWith([path]);
  });

  it("shows the field errors the server returns", async () => {
    vi.mocked(createChild).mockResolvedValue({ ok: false, fieldErrors: { name: FAMILY_COPY.childNameTooLong } });
    render(<ChildForm familyId={FAMILY} />);
    fireEvent.change(screen.getByLabelText(FAMILY_COPY.childNameLabel), { target: { value: "Mia" } });
    submit();
    expect(await screen.findByText(FAMILY_COPY.childNameTooLong)).toBeInTheDocument();
  });

  it("calls onCancel from the Cancel button", () => {
    const onCancel = vi.fn();
    render(<ChildForm familyId={FAMILY} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole("button", { name: FAMILY_COPY.cancel }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("ChildForm (edit)", () => {
  const child = { id: CHILD_ID, name: "Mia", color: "#16a34a", avatarUrl: null };

  it("starts with the child's name and color", () => {
    render(<ChildForm familyId={FAMILY} child={child} />);
    expect(screen.getByLabelText(FAMILY_COPY.childNameLabel)).toHaveValue("Mia");
    expect(screen.getByRole("radio", { name: COLOR_NAMES.green })).toBeChecked();
  });

  it("updates the child with its id and the new color", async () => {
    render(<ChildForm familyId={FAMILY} child={child} />);
    fireEvent.click(screen.getByRole("radio", { name: COLOR_NAMES.purple }));
    submit(FAMILY_COPY.saveChild);
    await waitFor(() => expect(updateChild).toHaveBeenCalledTimes(1));
    expect(updateChild).toHaveBeenCalledWith({ id: CHILD_ID, name: "Mia", color: "#9333ea" });
    expect(createChild).not.toHaveBeenCalled();
  });
});
