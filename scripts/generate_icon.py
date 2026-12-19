import os
from PIL import Image, ImageDraw

def create_app_icon():
    os.makedirs('build', exist_ok=True)
    size = (512, 512)
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Rounded rectangle background
    # Gradient simulation with concentric rounded rectangles
    padding = 24
    radius = 110
    
    # Outer glow / border
    draw.rounded_rectangle(
        [padding - 4, padding - 4, size[0] - padding + 4, size[1] - padding + 4],
        radius=radius + 4,
        fill=(16, 185, 129, 60)
    )

    # Main dark body
    draw.rounded_rectangle(
        [padding, padding, size[0] - padding, size[1] - padding],
        radius=radius,
        fill=(15, 23, 42, 255), # slate-900
        outline=(52, 211, 153, 255), # emerald-400
        width=12
    )

    # Sound wave lines and metronome/musical symbol
    # Center headphone / waveform / musical note
    center_x = size[0] // 2
    center_y = size[1] // 2

    # Draw sound wave bars
    bar_color = (52, 211, 153, 255) # emerald-400
    cyan_color = (56, 189, 248, 255) # sky-400

    bars = [
        (-140, 70, cyan_color),
        (-100, 120, cyan_color),
        (-60, 190, bar_color),
        (-20, 240, bar_color),
        (20, 240, bar_color),
        (60, 190, bar_color),
        (100, 120, cyan_color),
        (140, 70, cyan_color),
    ]

    for offset_x, height, color in bars:
        x = center_x + offset_x
        y0 = center_y - height // 2
        y1 = center_y + height // 2
        draw.rounded_rectangle([x - 10, y0, x + 10, y1], radius=10, fill=color)

    # Add a glowing center dot / metronome accent
    draw.ellipse([center_x - 18, center_y - 18, center_x + 18, center_y + 18], fill=(255, 255, 255, 255))

    # Save PNG
    png_path = os.path.join('build', 'icon.png')
    img.save(png_path, format='PNG')
    print(f"Saved {png_path}")

    # Save multi-size ICO
    ico_path = os.path.join('build', 'icon.ico')
    sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    icon_images = [img.resize(s, Image.Resampling.LANCZOS) for s in sizes]
    icon_images[0].save(
        ico_path,
        format='ICO',
        sizes=[(s[0], s[1]) for s in sizes],
        append_images=icon_images[1:]
    )
    print(f"Saved {ico_path}")

if __name__ == '__main__':
    create_app_icon()
