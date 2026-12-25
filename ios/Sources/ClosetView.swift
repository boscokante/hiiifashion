import SwiftUI
import PhotosUI

struct ClosetView: View {
    enum Shelf: Hashable { case all, category(Category), wash, retired }
    @Environment(ClosetStore.self) private var store
    @State private var shelf = Shelf.all
    @State private var search = ""
    @State private var picking = false
    @State private var picked: Set<String> = []
    @State private var open: Piece?
    @State private var adding = false
    @State private var naming: LookEditor.Mode?
    @ScaledMetric private var column: CGFloat = 150

    private var pieces: [Piece] {
        store.closet.pieces.filter { p in
            let here: Bool = switch shelf {
            case .all: !p.retired
            case .category(let c): p.category == c && !p.retired
            case .wash: p.inWash && !p.retired
            case .retired: p.retired
            }
            return here && (search.isEmpty || (p.name + " " + p.category.title).localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        let dirty = store.closet.pieces.filter { $0.inWash && !$0.retired }.count
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Chip(title: "All", on: shelf == .all) { shelf = .all }
                            ForEach(Category.allCases) { c in Chip(title: c.title, on: shelf == .category(c)) { shelf = .category(c) } }
                            Chip(title: "In the wash", on: shelf == .wash) { shelf = .wash }
                            Chip(title: "Retired", on: shelf == .retired) { shelf = .retired }
                        }.padding(.horizontal, 16)
                    }
                    if dirty > 0 && !picking {
                        Button(dirty == 1 ? "Mark 1 piece clean" : "Mark all \(dirty) clean") { store.everythingClean() }.buttonStyle(BigButton(color: .wash)).padding(.horizontal, 16)
                    }
                    Text(picking ? "Tap the pieces that go together" : pieces.count == 1 ? "1 piece" : "\(pieces.count) pieces").font(.subheadline).foregroundStyle(.secondary).padding(.horizontal, 16)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: column), spacing: 12, alignment: .top)], spacing: 18) {
                        ForEach(pieces) { p in
                            Button { if picking { picked.formSymmetricDifference([p.id]) } else { open = p } } label: { PieceCard(piece: p, selected: picking && picked.contains(p.id)) }
                                .buttonStyle(.plain).accessibilityAddTraits(picking && picked.contains(p.id) ? .isSelected : [])
                        }
                    }.padding(.horizontal, 16)
                }.padding(.bottom, 24)
            }
            .navigationTitle("Closet").searchable(text: $search, prompt: "Search closet")
            .toolbar {
                if picking {
                    ToolbarItem(placement: .topBarLeading) { Button("Cancel") { stop() } }
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Save look (\(picked.count))") {
                            let chosen = store.closet.pieces.filter { picked.contains($0.id) }.sorted { $0.category.wearOrder < $1.category.wearOrder }
                            naming = .new(name: "", pieces: chosen.map(\.id), from: nil)
                        }.bold().disabled(picked.count < 2)
                    }
                } else {
                    ToolbarItem(placement: .topBarLeading) { Button("Make a look") { picking = true } }
                    ToolbarItem(placement: .topBarTrailing) { Button("Add piece", systemImage: "plus") { adding = true } }
                }
            }
            .sheet(item: $open) { PieceEditor(piece: $0) }
            .sheet(isPresented: $adding) { AddPiece() }
            .sheet(item: $naming) { LookEditor(mode: $0) { _ in stop() } }
        }
    }

    private func stop() { picking = false; picked = [] }
}

struct PieceEditor: View {
    @Environment(ClosetStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State var piece: Piece

    var body: some View {
        let looks = store.looks(using: piece.id)
        NavigationStack {
            Form {
                ClosetPhoto(name: piece.photo).frame(maxWidth: .infinity).frame(height: 260)
                TextField("Name", text: $piece.name)
                Picker("Category", selection: $piece.category) { ForEach(Category.allCases) { Text($0.title).tag($0) } }
                Toggle("In the wash", isOn: $piece.inWash).tint(.wash)
                Section {
                    Toggle("Retired", isOn: $piece.retired)
                } footer: { Text("Retired pieces stay in your history but never show up as something to wear.") }
                Section("Looks") { if looks.isEmpty { Text("Not in a look yet").foregroundStyle(.secondary) }; ForEach(looks) { Text($0.name) } }
            }
            .navigationTitle(piece.name).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { store.update(piece); dismiss() }.disabled(piece.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}

struct AddPiece: View {
    @Environment(ClosetStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var item: PhotosPickerItem?
    @State private var original: UIImage?
    @State private var cutOut: UIImage?
    @State private var useCutOut = true
    @State private var working = false
    @State private var camera = false
    @State private var problem: String?
    @State private var name = ""
    @State private var category = Category.tops

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if let image = useCutOut ? cutOut ?? original : original {
                        Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: .infinity).frame(height: 260)
                    }
                    if working { HStack { ProgressView(); Text("Cutting out the background") } }
                    PhotosPicker(original == nil ? "Choose a photo" : "Choose a different photo", selection: $item, matching: .images)
                    if UIImagePickerController.isSourceTypeAvailable(.camera) { Button("Take a photo") { camera = true } }
                    if cutOut != nil { Toggle("Remove background", isOn: $useCutOut) }
                } footer: { if let problem { Text(problem) } }
                TextField("Name", text: $name, prompt: Text("Black button up"))
                Picker("Category", selection: $category) { ForEach(Category.allCases) { Text($0.title).tag($0) } }
            }
            .navigationTitle("Add a piece").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add", action: add).disabled(original == nil || working || name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .onChange(of: item) { _, new in
                guard let new else { return }
                Task {
                    if let data = try? await new.loadTransferable(type: Data.self), let image = UIImage(data: data) { await prepare(image) }
                    else { problem = "That photo couldn't be opened. Try another one." }
                }
            }
            .fullScreenCover(isPresented: $camera) {
                Camera { image in camera = false; if let image { Task { await prepare(image) } } }.ignoresSafeArea()
            }
        }
    }

    private func prepare(_ image: UIImage) async {
        problem = nil; cutOut = nil; working = true
        let small = PhotoPrep.shrink(image)
        original = small
        cutOut = await Task.detached { await PhotoPrep.cutOut(small) }.value
        if cutOut == nil { problem = "The background couldn't be removed, so the whole photo will be used." }
        working = false
    }

    private func add() {
        guard let image = useCutOut ? cutOut ?? original : original else { return }
        do {
            let photo = try store.addPhoto(image)
            store.update(Piece(name: name.trimmingCharacters(in: .whitespaces), category: category, photo: photo))
            dismiss()
        } catch { problem = "That photo didn't save. \(error.localizedDescription)" }
    }
}
