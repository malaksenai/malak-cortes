import { createClient } from "@supabase/supabase-js";

export const supabase = __SUPABASE_URL__ ? createClient(__SUPABASE_URL__, __SUPABASE_KEY__) : null;

export function cloudPortfolio(userId, defaults) {
  const table = () => supabase.from("malak_portfolios");
  const photos = supabase.storage.from("malak-photos");

  async function read() {
    const { data, error } = await table().select("payload, revision").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return data || { payload: defaults(), revision: null };
  }

  return {
    async read() {
      return (await read()).payload;
    },
    async write(change) {
      for (let retry = 0; retry < 4; retry++) {
        const { payload, revision } = await read();
        change(payload);
        if (revision === null) {
          const { error } = await table().insert({ user_id: userId, payload });
          if (!error) return payload;
          if (error.code === "23505") continue;
          throw error;
        }
        const { data, error } = await table()
          .update({ payload, revision: revision + 1 })
          .eq("user_id", userId)
          .eq("revision", revision)
          .select("revision")
          .maybeSingle();
        if (error) throw error;
        if (data) return payload;
      }
      throw new Error("O portfólio mudou em outro dispositivo. Tente salvar novamente.");
    },
    async upload(photo) {
      const path = userId + "/" + crypto.randomUUID() + ".jpg";
      const { error } = await photos.upload(path, photo, { contentType: "image/jpeg" });
      if (error) throw error;
      return path;
    },
    async download(path) {
      if (path.startsWith("passado:")) {
        const { data, error } = await supabase.from("malak_theme_backgrounds")
          .select("jpeg_base64")
          .eq("user_id", userId)
          .eq("tab", path.slice("passado:".length))
          .maybeSingle();
        if (error) throw error;
        if (!data) return null;
        const bytes = Uint8Array.from(atob(data.jpeg_base64), (character) => character.charCodeAt(0));
        return new Blob([bytes], { type: "image/jpeg" });
      }
      const { data, error } = await photos.download(path);
      if (error) throw error;
      return data;
    },
    async remove(path) {
      const { error } = await photos.remove([path]);
      if (error) throw error;
    }
  };
}
