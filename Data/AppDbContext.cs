using Microsoft.EntityFrameworkCore;
using TravelBoast.API.Models;

namespace TravelBoast.API.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

        public DbSet<User> Users { get; set; }
        public DbSet<RouteMap> Routes { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<User>(entity =>
            {
                entity.ToTable("Users");
                entity.HasKey(u => u.Id);
            });

            modelBuilder.Entity<RouteMap>(entity =>
            {
                entity.ToTable("Routes");
                entity.HasKey(r => r.Id);
            });
        }
    }
}