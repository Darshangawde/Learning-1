import math
import sys
import os
import pygame


def clamp(value: float, min_value: float, max_value: float) -> float:
    return max(min_value, min(max_value, value))


def rects_overlap(a: pygame.Rect, b: pygame.Rect) -> bool:
    return a.colliderect(b)


def create_level(screen_width: int, screen_height: int):
    width = 3600
    height = 1200

    platforms = []  # list[pygame.Rect]
    ground_y = 480
    # Ground segments
    for i in range(0, width, 360):
        platforms.append(pygame.Rect(i, ground_y, 360, 60))

    # Floating platforms
    platforms.extend([
        pygame.Rect(240, ground_y - 120, 120, 20),
        pygame.Rect(420, ground_y - 200, 120, 20),
        pygame.Rect(700, ground_y - 160, 120, 20),
        pygame.Rect(980, ground_y - 120, 150, 20),
        pygame.Rect(1250, ground_y - 180, 150, 20),
        pygame.Rect(1600, ground_y - 140, 120, 20),
        pygame.Rect(1900, ground_y - 220, 180, 20),
        pygame.Rect(2300, ground_y - 180, 160, 20),
        pygame.Rect(2650, ground_y - 140, 120, 20),
    ])

    # Stairs
    for i in range(5):
        platforms.append(pygame.Rect(3050 + i * 40, ground_y - i * 26, 38, 26))

    # Coins
    coins = []  # list[pygame.Rect]
    coin_size = 16
    coin_y = ground_y - 180
    for i in range(6):
        coins.append(pygame.Rect(450 + i * 70, coin_y, coin_size, coin_size))
    coins.append(pygame.Rect(1000, ground_y - 160 - 30, coin_size, coin_size))
    coins.append(pygame.Rect(1260, ground_y - 180 - 30, coin_size, coin_size))
    coins.append(pygame.Rect(1900, ground_y - 220 - 30, coin_size, coin_size))

    # Enemies
    enemies = []  # list[dict]
    goomba_w, goomba_h = 32, 26
    enemies.append({
        "rect": pygame.Rect(800, ground_y - goomba_h, goomba_w, goomba_h),
        "vx": -90.0,
        "vy": 0.0,
    })
    enemies.append({
        "rect": pygame.Rect(1500, ground_y - goomba_h, goomba_w, goomba_h),
        "vx": 90.0,
        "vy": 0.0,
    })
    enemies.append({
        "rect": pygame.Rect(2200, ground_y - goomba_h, goomba_w, goomba_h),
        "vx": -90.0,
        "vy": 0.0,
    })

    goal = pygame.Rect(width - 140, ground_y, 24, 60)
    spawn = pygame.Rect(60, ground_y - 40, 28, 40)  # player initial rect

    return {
        "width": width,
        "height": height,
        "platforms": platforms,
        "coins": coins,
        "enemies": enemies,
        "goal": goal,
        "spawn": spawn,
        "ground_y": ground_y,
    }


def draw_coin(surface: pygame.Surface, world_x: float, world_y: float, camera_x: float):
    cx = int(world_x - camera_x)
    cy = int(world_y)
    pygame.draw.circle(surface, (255, 213, 79), (cx + 8, cy + 8), 8)
    pygame.draw.rect(surface, (255, 236, 179), pygame.Rect(cx + 6, cy + 4, 4, 16))


def draw_flag(surface: pygame.Surface, goal: pygame.Rect, camera_x: float):
    gx = goal.x - camera_x
    pygame.draw.rect(surface, (207, 216, 220), pygame.Rect(int(gx), goal.y - 100, 6, 100))
    points = [
        (int(gx + 6), goal.y - 90),
        (int(gx + 32), goal.y - 80),
        (int(gx + 6), goal.y - 70)
    ]
    pygame.draw.polygon(surface, (67, 160, 71), points)


def main():
    pygame.init()

    screen_width, screen_height = 960, 540
    screen = pygame.display.set_mode((screen_width, screen_height))
    pygame.display.set_caption("Mini Mario-like (Pygame)")
    clock = pygame.time.Clock()

    # Physics constants
    GRAVITY_Y = 2200.0
    MOVE_ACCEL = 3200.0
    MAX_SPEED_X = 500.0
    JUMP_SPEED = 900.0
    GROUND_FRICTION = 0.88

    level = create_level(screen_width, screen_height)

    player = {
        "rect": level["spawn"].copy(),
        "vx": 0.0,
        "vy": 0.0,
        "on_ground": False,
        "invincible": 0.0,
    }

    state = {
        "score": 0,
        "lives": 3,
        "running": True,
        "won": False,
        "message": "",
    }

    camera_x = 0.0

    font = pygame.font.SysFont(None, 24)
    big_font = pygame.font.SysFont(None, 36)

    def update_hud_message():
        if state["running"] and not state["won"]:
            state["message"] = ""

    def respawn():
        player["rect"] = level["spawn"].copy()
        player["vx"] = 0.0
        player["vy"] = 0.0
        player["on_ground"] = False

    def restart():
        nonlocal level, camera_x
        level = create_level(screen_width, screen_height)
        state["score"] = 0
        state["lives"] = 3
        state["running"] = True
        state["won"] = False
        state["message"] = ""
        camera_x = 0.0
        respawn()

    def lose_life():
        state["lives"] -= 1
        update_hud_message()
        if state["lives"] <= 0:
            state["running"] = False
            state["message"] = "Game over! Press R to restart"
        else:
            respawn()

    def player_hit():
        if player["invincible"] > 0:
            return
        player["invincible"] = 1.2
        lose_life()

    def resolve_collisions_x(rect: pygame.Rect, vx: float) -> float:
        collided = False
        for p in level["platforms"]:
            if rect.colliderect(p):
                if vx > 0:
                    rect.right = p.left
                elif vx < 0:
                    rect.left = p.right
                vx = 0.0
                collided = True
        return vx

    def resolve_collisions_y(rect: pygame.Rect, vy: float, set_ground: bool) -> float:
        on_ground_local = False
        for p in level["platforms"]:
            if rect.colliderect(p):
                if vy > 0:
                    rect.bottom = p.top
                    vy = 0.0
                    on_ground_local = True
                elif vy < 0:
                    rect.top = p.bottom
                    vy = 0.0
        if set_ground:
            player["on_ground"] = on_ground_local
        return vy

    fixed_dt = 1.0 / 120.0
    accumulator = 0.0
    last_ticks = pygame.time.get_ticks() / 1000.0

    while True:
        # Timing
        now = pygame.time.get_ticks() / 1000.0
        dt = min(0.05, now - last_ticks)
        last_ticks = now
        accumulator += dt

        # Input
        jump_pressed = False
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                pygame.quit()
                sys.exit(0)
            if event.type == pygame.KEYDOWN:
                if event.key == pygame.K_r:
                    restart()
                if event.key in (pygame.K_SPACE, pygame.K_w, pygame.K_UP):
                    jump_pressed = True

        keys = pygame.key.get_pressed()
        move_dir = (1 if keys[pygame.K_d] or keys[pygame.K_RIGHT] else 0) - (1 if keys[pygame.K_a] or keys[pygame.K_LEFT] else 0)
        jump_held = keys[pygame.K_SPACE] or keys[pygame.K_w] or keys[pygame.K_UP]

        while accumulator >= fixed_dt:
            accumulator -= fixed_dt
            if state["running"]:
                # Horizontal movement
                player["vx"] += move_dir * MOVE_ACCEL * fixed_dt
                player["vx"] = clamp(player["vx"], -MAX_SPEED_X, MAX_SPEED_X)

                # Jump
                if (jump_pressed or jump_held) and player["on_ground"]:
                    player["vy"] = -JUMP_SPEED
                    player["on_ground"] = False

                # Gravity
                player["vy"] += GRAVITY_Y * fixed_dt

                # Integrate X, then resolve
                player["rect"].x += int(player["vx"] * fixed_dt)
                player["vx"] = resolve_collisions_x(player["rect"], player["vx"])

                # Integrate Y, then resolve
                player["rect"].y += int(player["vy"] * fixed_dt)
                player["vy"] = resolve_collisions_y(player["rect"], player["vy"], True)

                # Friction when idle on ground
                if player["on_ground"] and move_dir == 0:
                    player["vx"] *= GROUND_FRICTION
                    if abs(player["vx"]) < 2:
                        player["vx"] = 0.0

                # Fell off world
                if player["rect"].y > level["height"] + 200:
                    lose_life()

                # Coins
                for i in range(len(level["coins"]) - 1, -1, -1):
                    c = level["coins"][i]
                    if rects_overlap(player["rect"], c):
                        level["coins"].pop(i)
                        state["score"] += 100
                        update_hud_message()

                # Enemies update and collisions
                for e in level["enemies"]:
                    # Move X
                    e["rect"].x += int(e["vx"] * fixed_dt)
                    # Turn around on collision with platforms
                    hit_wall = False
                    for p in level["platforms"]:
                        if e["rect"].colliderect(p):
                            if e["vx"] > 0:
                                e["rect"].right = p.left
                            elif e["vx"] < 0:
                                e["rect"].left = p.right
                            e["vx"] *= -1
                            hit_wall = True
                    # Gravity and Y
                    e["vy"] += GRAVITY_Y * fixed_dt
                    e["rect"].y += int(e["vy"] * fixed_dt)
                    for p in level["platforms"]:
                        if e["rect"].colliderect(p):
                            if e["vy"] > 0:
                                e["rect"].bottom = p.top
                                e["vy"] = 0.0
                            elif e["vy"] < 0:
                                e["rect"].top = p.bottom
                                e["vy"] = 0.0

                    # Player vs enemy
                    if rects_overlap(player["rect"], e["rect"]):
                        player_bottom = player["rect"].bottom
                        enemy_top = e["rect"].top
                        if player["vy"] > 0 and (player_bottom - enemy_top) < 18:
                            # stomp
                            e["rect"].inflate_ip(-e["rect"].width, -e["rect"].height)  # mark as dead by shrinking
                            e["vx"] = 0.0
                            e["vy"] = 0.0
                            state["score"] += 200
                            player["vy"] = -0.55 * JUMP_SPEED
                            update_hud_message()
                        else:
                            player_hit()

                # Remove dead enemies (shrunk to zero size)
                level["enemies"] = [e for e in level["enemies"] if e["rect"].width > 0 and e["rect"].height > 0]

                # Win condition
                if rects_overlap(player["rect"], level["goal"]):
                    state["running"] = False
                    state["won"] = True
                    state["message"] = "You win! Press R to restart"

                # Camera follow
                target_cam = player["rect"].centerx - screen_width / 2
                camera_x += (target_cam - camera_x) * 0.12
                camera_x = clamp(camera_x, 0.0, float(level["width"] - screen_width))

                # timers
                if player["invincible"] > 0:
                    player["invincible"] -= fixed_dt

        # Render
        # Sky gradient-ish
        screen.fill((123, 209, 255))
        pygame.draw.rect(screen, (181, 236, 255), pygame.Rect(0, screen_height // 2, screen_width, screen_height // 2))

        # Hills (parallax)
        parallax = 0.4
        start = camera_x * parallax
        base_y = screen_height - 80
        hill_color = (155, 226, 125)
        for i in range(-1, 8):
            cx = int((i * 240) - (start % 240))
            pygame.draw.circle(screen, hill_color, (cx + 120, base_y), 120)

        # World elements
        # Platforms
        for p in level["platforms"]:
            r = pygame.Rect(int(p.x - camera_x), p.y, p.width, p.height)
            pygame.draw.rect(screen, (76, 140, 74), r)
            top = pygame.Rect(r.x, r.y, r.width, 6)
            pygame.draw.rect(screen, (95, 168, 93), top)

        # Coins
        for c in level["coins"]:
            draw_coin(screen, c.x, c.y, camera_x)

        # Goal flag
        draw_flag(screen, level["goal"], camera_x)

        # Enemies
        for e in level["enemies"]:
            er = pygame.Rect(int(e["rect"].x - camera_x), e["rect"].y, e["rect"].width, e["rect"].height)
            pygame.draw.rect(screen, (141, 110, 99), er)
            foot = pygame.Rect(er.x, er.bottom - 6, er.width, 6)
            pygame.draw.rect(screen, (109, 76, 65), foot)
            eye1 = pygame.Rect(er.x + 8, er.y + 8, 4, 4)
            eye2 = pygame.Rect(er.right - 12, er.y + 8, 4, 4)
            pygame.draw.rect(screen, (0, 0, 0), eye1)
            pygame.draw.rect(screen, (0, 0, 0), eye2)

        # Player
        flicker = player["invincible"] > 0 and (int(pygame.time.get_ticks() / 100) % 2 == 0)
        if not flicker:
            pr = pygame.Rect(int(player["rect"].x - camera_x), player["rect"].y, player["rect"].width, player["rect"].height)
            pygame.draw.rect(screen, (229, 57, 53), pr)
            hat = pygame.Rect(pr.x - 2, pr.y - 8, pr.width + 4, 12)
            pygame.draw.rect(screen, (183, 28, 28), hat)
            face = pygame.Rect(pr.x + 6, pr.y + 8, pr.width - 12, 12)
            pygame.draw.rect(screen, (255, 214, 163), face)

        # HUD
        score_surf = font.render(f"Score: {state['score']}", True, (0, 0, 0))
        lives_surf = font.render(f"Lives: {state['lives']}", True, (0, 0, 0))
        screen.blit(score_surf, (12, 12))
        screen.blit(lives_surf, (12, 36))

        if state["message"]:
            msg_surf = big_font.render(state["message"], True, (0, 0, 0))
            screen.blit(msg_surf, (screen_width // 2 - msg_surf.get_width() // 2, 64))

        help_surf = font.render("Arrows/WASD move, Space jump, R restart", True, (0, 0, 0))
        screen.blit(help_surf, (12, screen_height - 28))

        pygame.display.flip()
        clock.tick(60)


if __name__ == "__main__":
    # Allow headless run (no video) if SDL_VIDEODRIVER=dummy is set
    # Useful for CI or remote environments
    if os.environ.get("SDL_VIDEODRIVER") == "dummy":
        os.environ["SDL_AUDIODRIVER"] = "dummy"
    main()

