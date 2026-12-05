using System.Net.Http.Json;
using TodoApp.Core.DTOs;

namespace TodoApp.Tests;

public class ListOrderingTests : IClassFixture<TodoAppFactory>
{
    private readonly TodoAppFactory _factory;

    public ListOrderingTests(TodoAppFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task GetAllTasks_CreatedInSequence_ReturnsInCreationOrder()
    {
        var client = await _factory.CreateAuthenticatedClientAsync();
        var created = new List<Guid>();
        foreach (var title in new[] { "Alpha", "Bravo", "Charlie", "Delta", "Echo" })
        {
            created.Add((await client.CreateTaskAsync(title)).Id);
        }

        var result = await client.GetFromJsonAsync<List<TodoTaskDto>>("/api/todotask");

        Assert.Equal(created, result!.Select(t => t.Id));
    }

    [Fact]
    public async Task GetAllCategories_CreatedInSequence_ReturnsInCreationOrder()
    {
        var client = await _factory.CreateAuthenticatedClientAsync();
        var created = new List<Guid>();
        foreach (var name in new[] { "Alpha", "Bravo", "Charlie", "Delta", "Echo" })
        {
            created.Add((await client.CreateCategoryAsync(name)).Id);
        }

        var result = await client.GetFromJsonAsync<List<CategoryDto>>("/api/category");

        Assert.Equal(created, result!.Select(c => c.Id));
    }
}
